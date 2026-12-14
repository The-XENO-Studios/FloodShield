"""Run IBM-ESA TerraMind-base-Flood (as published, or adapted to Bangladesh) on the Feni flood (August 2024) and
score it against UNOSAT next to our U-Net. Feni is the FINAL check only: nothing is chosen with it.

Inputs use exactly the same date rule as the Bangladesh training data (external/bgd_data.py), so nothing about the
Feni flood (such as when it began) is used: for each of our passes E inside a UNOSAT window,
  radar   same-orbit passes ~E-30 d | ~E-12 d | E | ~E+12 d (E again if there is none)
  optical the least-cloudy Sentinel-2 L2A day near each of those dates
  DEM     Copernicus GLO-30
A window's flood map is the union over the same passes our U-Net uses, scored on the same pixels.

Runs in .venv-tt:
    .venv-tt\\Scripts\\python.exe -m external.ibm_feni                    (IBM's model as published, threshold 0.5)
    .venv-tt\\Scripts\\python.exe -m external.ibm_feni --model bgd-ft1 --threshold 0.6
"""

import argparse
import datetime as dt
import json
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import planetary_computer
import pystac_client
import torch

from floodmodel.scenes import STAC

from .bgd_data import mosaic, radar_dates, s2_day
from .common import CACHE, EXT, KEY, OUT, grid, ours, passes, score, unosat, WINDOWS
from .ibm_model import S2_BANDS, build, flood_probability

S2_DIR = EXT / "s2" / KEY
DEM_FILE = EXT / "dem" / f"{KEY}.npy"
MODELS = EXT.parent / "models"


def s2_stack(catalog, bounds, shape, target, days):
    d, items = s2_day(catalog, bounds, target, days)
    if not items:
        return None, np.zeros((12, *shape), np.float32)
    f = S2_DIR / f"{d}.npy"
    if not f.exists():
        t0 = time.time()
        with ThreadPoolExecutor(6) as pool:
            stack = np.stack(list(pool.map(lambda b: mosaic(items, b, bounds, shape, nodata=0), S2_BANDS)))
        S2_DIR.mkdir(parents=True, exist_ok=True)
        np.save(f, np.nan_to_num(stack, nan=0).clip(0, 65535).astype(np.uint16))
        print(f"  Sentinel-2 {d} downloaded ({time.time() - t0:.0f}s)", flush=True)
    return str(d), np.load(f).astype(np.float32)  # 0 = no data, as IBM's loader feeds


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=None, help="fine-tuned name, e.g. bgd-ft1 (data/models/ibm-terramind-flood-<name>.pt)")
    ap.add_argument("--threshold", type=float, default=0.5, help="chosen on the Bangladesh validation event, never on Feni")
    args = ap.parse_args()
    tag = args.model or "base"

    bounds, shape, _ = grid()
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    events = sorted({d for w in WINDOWS.values() for d in ours(w)[2]})
    by_date = {r["date"]: r for r in passes()}
    dem = np.load(DEM_FILE)
    model, missing, unexpected = build()
    assert not missing and not unexpected
    if args.model:
        state = torch.load(MODELS / f"ibm-terramind-flood-{args.model}.pt", map_location="cpu", weights_only=False)
        model.load_state_dict(state["state_dict"])
        model.eval()

    per_event, flood_by_date = [], {}
    for E in events:
        steps = radar_dates(catalog, bounds, dt.date.fromisoformat(E).isoformat())
        s1 = np.stack([np.stack([mosaic(its, b, bounds, shape, db=True) for b in ("vv", "vh")]) for its in steps], axis=1)
        s2, s2d = [], []
        for k, its in enumerate(steps):
            d, a = s2_stack(catalog, bounds, shape, its[0].datetime.date(), 5 if k == 2 else 10)
            s2.append(a)
            s2d.append(d)
        x = {"S2L2A": np.stack(s2, axis=1), "S1RTC": s1, "DEM": np.repeat(dem[None, None], 4, axis=1)}
        t0 = time.time()
        prob = flood_probability(model, x)
        secs = round(time.time() - t0, 1)
        flood = prob > args.threshold
        np.save(CACHE / KEY / f"ibm-{tag}.{E}.npy", flood)
        np.save(CACHE / KEY / f"ibm-{tag}-prob.{E}.npy", prob.astype(np.float16))  # for external/seasonal.py
        flood_by_date[E] = flood
        radar = [str(its[0].datetime.date()) for its in steps]
        per_event.append({"event": E, "radar": radar, "s2": s2d, "floodPctOfArea": round(100 * flood.mean(), 2), "seconds": secs})
        print(f"{E}: radar {radar}  S2 {s2d}  flood {100 * flood.mean():.1f}% of area  ({secs}s)", flush=True)

    results = []
    for layer, window in WINDOWS.items():
        analysed, ref = unosat(layer)
        our_flood, our_valid, used = ours(window)
        ibm = np.zeros(shape, bool)
        for d in used:
            ibm |= flood_by_date[d] & np.isfinite(np.load(CACHE / KEY / f"{by_date[d]['pass']}.npy")).all(axis=0)
        common = analysed & our_valid
        r = {"unosatLayer": layer, "window": list(window), "dates": used,
             f"ibm-{tag}": score(ibm, ref, common), "ours-unet-resnet34-newdry": score(our_flood, ref, common)}
        results.append(r)
        i, o = r[f"ibm-{tag}"], r["ours-unet-resnet34-newdry"]
        print(f"{window[0]}..{window[1]}  dates {used}\n"
              f"   IBM ({tag}, thr {args.threshold})  IoU {i['iou']:.3f}  P {i['precision']:.3f}  R {i['recall']:.3f}  flood {i['floodPct']}%\n"
              f"   ours                IoU {o['iou']:.3f}  P {o['precision']:.3f}  R {o['recall']:.3f}  flood {o['floodPct']}%  (UNOSAT {i['unosatFloodPct']}%)", flush=True)

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"ibm-{tag}-vs-unosat.json").write_text(json.dumps({
        "event": KEY, "reference": "UNOSAT FL20240825BGD (CC BY-SA), agreement not accuracy",
        "ibm": f"TerraMind-base-Flood ({tag}), threshold {args.threshold} (chosen on the Bangladesh validation event)",
        "dateRule": "same-orbit E-30 / E-12 / E / E+12 (E if none), as external/bgd_data.py",
        "ours": "unet-resnet34, new water against the dry season (Feb-Mar), same orbit",
        "perEvent": per_event, "results": results}, indent=2))


if __name__ == "__main__":
    main()
