"""IBM's flood model + "normal water for this time of year" from Copernicus GFM's monthly reference water mask.

Why: on the same Sylhet haor wetlands IBM's model marks about a third of the area in May 2022 and in June 2024, but
UNOSAT calls it flood only in May 2022 (an early flash flood) and not in late June 2024, when the haors are normally
full. IBM's model has no idea what is normal for the season. GFM's reference water mask has, for each calendar
month, 1 = permanent water and 2 = water normally present in that month (Sentinel-1, 2017-2021). So:

    flood = IBM says flood  AND  GFM reference for that month is not 1 or 2

No training. Threshold chosen on the validation event (Sylhet June 2024) only.

    .venv-tt\\Scripts\\python.exe -m external.seasonal blocks      IBM probabilities + monthly normal water per block, scores
    .venv-tt\\Scripts\\python.exe -m external.seasonal feni 0.5    the final Feni check with that threshold
"""

import datetime as dt
import json
import sys
import urllib.request
from collections import defaultdict

import numpy as np
import pystac_client
import rasterio
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject

from .common import CACHE, EXT, KEY, OUT, grid, ours, passes, score, unosat, WINDOWS
from .ibm_finetune import DATA, RESULTS, THRESHOLDS, Block, counts, summary

GFM_STAC = "https://stac.eodc.eu/api/v1"
REF_DIR = EXT / "gfm" / "refwater"


def ref_hrefs(bounds, date):
    """GFM reference-water files for an area and a date (the month's mask), from items within a few days."""
    d = dt.date.fromisoformat(date)
    items = pystac_client.Client.open(GFM_STAC).search(
        collections=["GFM"], bbox=list(bounds), datetime=f"{d - dt.timedelta(days=6)}/{d + dt.timedelta(days=6)}",
        max_items=60).item_collection()
    hrefs = {it.assets["reference_water_mask"].href for it in items}
    # keep only the masks of this calendar month (the date range in the file name starts in that month)
    month = f"{d.month:02d}"
    return sorted(h for h in hrefs if f"_2017{month}" in h.rsplit("/", 1)[1])


def normal_water(bounds, shape, date):
    """(normal water mask, covered mask) on the grid: GFM reference 1 or 2 for that month."""
    transform = from_bounds(*bounds, shape[1], shape[0])
    normal, covered = np.zeros(shape, bool), np.zeros(shape, bool)
    for h in ref_hrefs(bounds, date):
        f = REF_DIR / h.rsplit("/", 1)[1]
        if not f.exists():
            REF_DIR.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(h, f)
        out = np.full(shape, np.nan, np.float32)
        with rasterio.open(f) as src:
            data = src.read(1).astype(np.float32)
            data[data == src.nodata] = np.nan
            reproject(data, out, src_transform=src.transform, src_crs=src.crs, src_nodata=np.nan,
                      dst_transform=transform, dst_crs="EPSG:4326", dst_nodata=np.nan, resampling=Resampling.nearest)
        has = np.isfinite(out)
        normal |= has & (out >= 1)
        covered |= has
    return normal, covered


def blocks_cmd():
    from .ibm_model import build, flood_probability
    model, missing, unexpected = build()
    assert not missing and not unexpected
    acc = {v: defaultdict(lambda: {t: np.zeros(3, np.int64) for t in THRESHOLDS}) for v in ("raw", "seasonal")}
    coverage = defaultdict(list)
    for d in sorted(p for p in DATA.glob("*/block*") if p.is_dir()):
        event = d.parent.name
        meta = json.loads(str(np.load(d / "meta.npy")))
        b = Block(d)
        label = np.asarray(b.label)
        probs, normals, valid = [], [], np.ones(label.shape, bool)
        for k in range(b.n):
            pf = d / f"ibm_base_prob_{k}.npy"
            x = b.inputs(k)
            if not pf.exists():
                np.save(pf, flood_probability(model, x).astype(np.float16))
            probs.append(np.load(pf).astype(np.float32))
            valid &= np.isfinite(x["S1RTC"][:, 2]).all(0)
            nf = d / f"gfm_normal_{k}.npy"
            if not nf.exists():
                nw, cov = normal_water(meta["bounds"], label.shape, meta["dates"][k]["event"])
                np.save(nf, np.stack([nw, cov]))
            nw, cov = np.load(nf)
            normals.append(nw)
            coverage[event].append(float(cov.mean()))
        for t in THRESHOLDS:
            raw = np.any([p > t for p in probs], axis=0)
            seas = np.any([(p > t) & ~n for p, n in zip(probs, normals)], axis=0)
            acc["raw"][event][t] += counts(raw, label, valid)
            acc["seasonal"][event][t] += counts(seas, label, valid)
        print(f"  {d.parent.name}/{d.name} done", flush=True)

    out = {}
    for v in acc:
        out[v] = {}
        for event in acc[v]:
            out[v][event] = {str(t): {k: round(x, 4) for k, x in summary(c).items()} for t, c in acc[v][event].items()}
    out["gfmCoverage"] = {e: round(float(np.mean(c)), 3) for e, c in coverage.items()}
    (RESULTS / "bgd-seasonal.json").write_text(json.dumps(out, indent=2))

    val = "sylhet-2024-06"
    best = max(THRESHOLDS, key=lambda t: out["seasonal"][val][str(t)]["iou"])
    print(f"\nthreshold chosen on validation ({val}), seasonal: {best}")
    for event in sorted(acc["raw"]):
        r, s5, sb = out["raw"][event]["0.5"], out["seasonal"][event]["0.5"], out["seasonal"][event][str(best)]
        print(f"{event:24} raw@0.5 IoU {r['iou']:.3f} P {r['precision']:.3f} R {r['recall']:.3f} | "
              f"seasonal@0.5 IoU {s5['iou']:.3f} P {s5['precision']:.3f} R {s5['recall']:.3f} | "
              f"seasonal@{best} IoU {sb['iou']:.3f} P {sb['precision']:.3f} R {sb['recall']:.3f}  (GFM covers {100 * out['gfmCoverage'][event]:.0f}%)")


def feni_cmd(threshold):
    """Final check on Feni: IBM base flood (same date rule) minus GFM's monthly normal water, vs UNOSAT."""
    bounds, shape, _ = grid()
    by_date = {r["date"]: r for r in passes()}
    results = []
    for layer, window in WINDOWS.items():
        analysed, ref = unosat(layer)
        our_flood, our_valid, used = ours(window)
        ibm = np.zeros(shape, bool)
        for d in used:
            prob_file = CACHE / KEY / f"ibm-base-prob.{d}.npy"
            flood = np.load(prob_file).astype(np.float32) > threshold
            nw, _ = normal_water(bounds, shape, d)
            ibm |= flood & ~nw & np.isfinite(np.load(CACHE / KEY / f"{by_date[d]['pass']}.npy")).all(axis=0)
        common = analysed & our_valid
        r = {"unosatLayer": layer, "window": list(window), "dates": used,
             "ibm-base-seasonal": score(ibm, ref, common), "ours-unet-resnet34-newdry": score(our_flood, ref, common)}
        results.append(r)
        i, o = r["ibm-base-seasonal"], r["ours-unet-resnet34-newdry"]
        print(f"{window[0]}..{window[1]}  dates {used}\n"
              f"   IBM + GFM normal water (thr {threshold})  IoU {i['iou']:.3f}  P {i['precision']:.3f}  R {i['recall']:.3f}  flood {i['floodPct']}%\n"
              f"   ours                                IoU {o['iou']:.3f}  P {o['precision']:.3f}  R {o['recall']:.3f}  flood {o['floodPct']}%  (UNOSAT {i['unosatFloodPct']}%)")
    (OUT / "ibm-base-seasonal-vs-unosat.json").write_text(json.dumps({
        "event": KEY, "reference": "UNOSAT FL20240825BGD (CC BY-SA), agreement not accuracy",
        "ibm": f"TerraMind-base-Flood as published, threshold {threshold} (chosen on Sylhet June 2024), minus GFM monthly reference water (1 or 2)",
        "results": results}, indent=2))


if __name__ == "__main__":
    if sys.argv[1] == "blocks":
        blocks_cmd()
    else:
        feni_cmd(float(sys.argv[2]))
