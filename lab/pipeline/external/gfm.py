"""Copernicus Global Flood Monitoring (GFM) over Feni, August 2024, scored against UNOSAT next to our model.

GFM is the EU's operational Sentinel-1 flood service (three algorithms, DLR / TU Wien / LIST, combined into an
"ensemble"). Its maps are public in EODC's STAC catalogue (no account). We download, for every GFM item over
Feni from 1 Aug to 15 Sep 2024:
  ensemble_flood_extent  1 = flood (GFM already removes its own "reference water", i.e. normal water)
  exclusion_mask         1 = GFM cannot map water here (radar shadow, dense city, ...)
Each date has a few overlapping scene slices; they are combined (flood if any slice says flood).

Per UNOSAT window, which dates:
  same-dates : only GFM maps from the same pass dates our model used (the fair head-to-head)
  all-dates  : every GFM map inside the window that reaches Feni
and which pixels:
  where-gfm-looks : only pixels GFM did not exclude (fair to GFM's method)
  whole-area      : all of UNOSAT's analysed area; GFM's excluded pixels count as "no flood", because a plot there
                    would never be paid from GFM's map
Over Feni, GFM's exclusion mask covers about 47% of the area, so the two differ a lot.

    python -m external.gfm
"""

import json
import time
import urllib.request
from collections import defaultdict

import numpy as np
import pystac_client

from .common import EXT, KEY, OUT, grid, ours, score, to_grid, unosat, WINDOWS

STAC = "https://stac.eodc.eu/api/v1"
LAYERS = ("ensemble_flood_extent", "exclusion_mask")
DIR = EXT / "gfm" / KEY


def download():
    bounds, _, _ = grid()
    items = pystac_client.Client.open(STAC).search(
        collections=["GFM"], bbox=list(bounds), datetime="2024-08-01/2024-09-15").item_collection()
    files = defaultdict(list)  # date -> [(flood file, exclusion file)]
    DIR.mkdir(parents=True, exist_ok=True)
    for it in items:
        got = {}
        for layer in LAYERS:
            href = it.assets[layer].href
            f = DIR / href.rsplit("/", 1)[1]
            if not f.exists():
                t0 = time.time()
                urllib.request.urlretrieve(href, f)
                print(f"  downloaded {f.name} ({f.stat().st_size / 1e6:.1f} MB, {time.time() - t0:.0f}s)", flush=True)
            got[layer] = f
        files[it.datetime.strftime("%Y-%m-%d")].append((got["ensemble_flood_extent"], got["exclusion_mask"]))
    return dict(sorted(files.items()))


def gfm_day(pairs):
    """One date: (flood, seen) on the Feni grid. seen = some slice has data there and GFM does not exclude it."""
    _, shape, _ = grid()
    flood, seen = np.zeros(shape, bool), np.zeros(shape, bool)
    for flood_file, excl_file in pairs:
        f = to_grid(flood_file)
        x = to_grid(excl_file)
        has = np.isfinite(f) & ~(np.nan_to_num(x, nan=0) == 1)
        flood |= has & (np.nan_to_num(f, nan=0) == 1)
        seen |= has
    return flood, seen


def main():
    files = download()
    print("GFM dates over Feni:", ", ".join(f"{d} ({len(p)} slices)" for d, p in files.items()), flush=True)
    days = {d: gfm_day(p) for d, p in files.items()}
    _, shape, _ = grid()
    # seenPctOfArea: share of the Feni box GFM mapped that date (not "no data", not excluded)
    per_date = {d: {"floodPctOfSeen": round(100 * fl[se].mean(), 2) if se.any() else None,
                    "seenPctOfArea": round(100 * se.mean(), 1)} for d, (fl, se) in days.items()}

    results = []
    for layer, window in WINDOWS.items():
        analysed, ref = unosat(layer)
        our_flood, our_valid, used = ours(window)
        for dates_mode, dates in (("same-dates", used), ("all-dates", [d for d in days if window[0] <= d <= window[1]])):
            dates = [d for d in dates if d in days and days[d][1].any()]  # dates whose maps reach Feni at all
            g_flood, g_seen = np.zeros(shape, bool), np.zeros(shape, bool)
            for d in dates:
                g_flood |= days[d][0]
                g_seen |= days[d][1]  # looked at on at least one of the dates
            # "where GFM looks": only pixels GFM did not exclude (fair to its method)
            # "whole area": every analysed pixel; where GFM excludes, it never reports flood (what a farmer would get)
            for area_mode, common in (("where-gfm-looks", analysed & our_valid & g_seen), ("whole-area", analysed & our_valid)):
                results.append({
                    "unosatLayer": layer, "window": list(window), "dates": dates_mode, "area": area_mode, "gfmDates": dates,
                    "commonPctOfArea": round(100 * common.mean(), 1),
                    "gfm": score(g_flood, ref, common),
                    "ours-unet-resnet34-newdry": score(our_flood, ref, common),
                })
                r, o = results[-1], results[-1]["ours-unet-resnet34-newdry"]
                print(f"{window[0]}..{window[1]} {dates_mode:10} {area_mode:15} GFM dates {dates}  pixels {r['commonPctOfArea']}% of area\n"
                      f"   GFM  IoU {r['gfm']['iou']:.3f}  P {r['gfm']['precision']:.3f}  R {r['gfm']['recall']:.3f}  flood {r['gfm']['floodPct']}%\n"
                      f"   ours IoU {o['iou']:.3f}  P {o['precision']:.3f}  R {o['recall']:.3f}  flood {o['floodPct']}%"
                      f"  (UNOSAT {r['gfm']['unosatFloodPct']}%)", flush=True)

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "gfm-vs-unosat.json").write_text(json.dumps({
        "event": KEY, "reference": "UNOSAT FL20240825BGD (CC BY-SA), agreement not accuracy",
        "gfm": "Copernicus EMS Global Flood Monitoring, ensemble_flood_extent, via stac.eodc.eu collection GFM",
        "ours": "unet-resnet34, new water against the dry season (Feb-Mar), same orbit",
        "gfmPerDate": per_date, "results": results}, indent=2))


if __name__ == "__main__":
    main()
