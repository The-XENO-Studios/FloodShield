"""Step F: is the radar we TRAIN on the same as the radar the live service READS?

Training chips (Sen1Floods11) are Sentinel-1 GRD processed by Google Earth Engine: sigma0 in dB.
The live service (scenes.py) reads Microsoft Planetary Computer "sentinel-1-rtc": gamma0, terrain-corrected, -> dB.
Here we take TRAIN chips only (never valid / test / Bolivia), find the very same acquisition (same date, same
relative orbit) on Planetary Computer, read it on the chip's own grid, and compare the two pixel by pixel,
separately for water and land (from the hand labels).

If there is a steady offset (e.g. RTC is 1 dB brighter everywhere), the model sees slightly "wrong" brightness on
the live data. A per-band shift can then be added in infer.py, with its size taken from HERE (train chips), never
fitted on Feni.

    python -m floodmodel.domainshift [chips per country, default 6]
"""

import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import planetary_computer
import pystac_client
import rasterio
from rasterio.warp import Resampling, reproject

from .scenes import COLLECTION, STAC

LAB = Path(__file__).resolve().parents[2]
S1F = LAB / "data" / "sen1floods11"
OUT = LAB / "pipeline" / "results" / "domainshift.json"


def chip_grid(path):
    with rasterio.open(path) as src:
        return src.read().astype(np.float32), src.transform, src.crs, src.bounds


def read_rtc(item, transform, crs, shape):
    bands = []
    for b in ("vv", "vh"):
        with rasterio.open(planetary_computer.sign(item.assets[b].href)) as src:
            out = np.full(shape, np.nan, np.float32)
            reproject(rasterio.band(src, 1), out, src_nodata=src.nodata or 0, dst_transform=transform, dst_crs=crs,
                      dst_nodata=np.nan, resampling=Resampling.bilinear)
        with np.errstate(divide="ignore", invalid="ignore"):
            db = 10 * np.log10(out)
        db[~np.isfinite(db)] = np.nan
        bands.append(db)
    return np.stack(bands)


def main():
    per_country = int(sys.argv[1]) if len(sys.argv) > 1 else 6
    meta = {f["properties"]["location"]: f["properties"]
            for f in json.loads((S1F / "Sen1Floods11_Metadata.geojson").read_text())["features"]}
    with open(S1F / "splits" / "flood_train_data.csv") as fh:
        train = [row[0] for row in csv.reader(fh)]
    by_country = defaultdict(list)
    for s1 in train:
        by_country[s1.split("_")[0]].append(s1)

    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    diffs = {"water": [[], []], "land": [[], []]}
    used = []
    for country, chips in sorted(by_country.items()):
        m = meta.get(country)
        if m is None:
            print(f"{country}: not in metadata, skipped", flush=True)
            continue
        date = m["s1_date"].replace("/", "-")
        for name in chips[:per_country]:
            grd, transform, crs, b = chip_grid(S1F / "S1Hand" / name)
            label = rasterio.open(S1F / "LabelHand" / name.replace("S1Hand", "LabelHand")).read(1)
            items = [it for it in catalog.search(collections=[COLLECTION], bbox=[b.left, b.bottom, b.right, b.top],
                                                 datetime=f"{date}T00:00:00Z/{date}T23:59:59Z").item_collection()
                     if int(it.properties.get("sat:relative_orbit", -1)) == int(m["rel_orbit_num"])]
            if not items:
                print(f"{name}: no matching RTC scene on {date}", flush=True)
                continue
            rtc = read_rtc(items[0], transform, crs, grd.shape[1:])
            ok = np.isfinite(grd).all(0) & np.isfinite(rtc).all(0)
            for cls, v in (("water", 1), ("land", 0)):
                sel = ok & (label == v)
                for band in (0, 1):
                    d = (rtc[band] - grd[band])[sel]
                    if d.size:
                        diffs[cls][band].append(d[:: max(1, d.size // 20000)])  # up to ~20k pixels per chip
            used.append({"chip": name, "date": date, "rtcItem": items[0].id, "validPct": round(100 * ok.mean(), 1)})
            print(f"{name}: matched {items[0].id}, valid {100 * ok.mean():.0f}%", flush=True)

    summary = {}
    for cls in diffs:
        for band, bname in ((0, "VV"), (1, "VH")):
            if diffs[cls][band]:
                d = np.concatenate(diffs[cls][band])
                summary[f"{cls}-{bname}"] = {"pixels": int(d.size), "median_dB": round(float(np.median(d)), 2),
                                             "mean_dB": round(float(d.mean()), 2),
                                             "p25_dB": round(float(np.percentile(d, 25)), 2),
                                             "p75_dB": round(float(np.percentile(d, 75)), 2)}
    print("\nRTC minus GRD (dB), same pixels and acquisition, train chips only:")
    for k, v in summary.items():
        print(f"  {k:9} median {v['median_dB']:+.2f}  mean {v['mean_dB']:+.2f}  middle half {v['p25_dB']:+.2f}..{v['p75_dB']:+.2f}  ({v['pixels']} px)")
    OUT.write_text(json.dumps({"what": "Planetary Computer sentinel-1-rtc minus Sen1Floods11 S1Hand (GEE GRD), dB",
                               "split": "train only", "chips": used, "summary": summary}, indent=2))


if __name__ == "__main__":
    main()
