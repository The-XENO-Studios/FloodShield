"""A second way to define "normal water": the DRY SEASON, per orbit track.

The first way (event.py) uses passes from just before the flood. In the monsoon those already include wet paddy
and, in Feni 2024, water from an earlier flood in early August, so part of the big flood gets hidden.
Here, normal water is water seen in February–March (the driest months), from the same orbit track.
Both versions are kept and reported; neither is chosen because it gives nicer numbers.

    python -m floodmodel.dryseason feni-2024-08 2024-02-01 2024-03-31 [--model unet-resnet34-tta]

Use the same --model as for event.py (default: CURRENT.txt, else the first model).
"""

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from .event import CACHE, EVENTS, model_name, run_paths
from .infer import load_model, threshold_of, water_probability
from .scenes import find_passes, read_area


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("key")
    ap.add_argument("start")
    ap.add_argument("end")
    ap.add_argument("--model", default=None)
    args = ap.parse_args()
    key, start, end = args.key, args.start, args.end
    ev = EVENTS[key]
    cache = CACHE / key  # radar, shared by every model
    out, products = run_paths(key, model_name(args.model))
    meta = json.loads((out / "passes.json").read_text())
    orbits = {r["orbit"] for r in meta["passes"]}

    # two dry passes per orbit track are enough to catch rivers, ponds and permanent wetlands
    dry = [p for p in find_passes(ev["bounds"], start, end) if p.orbit in orbits]
    picked = {}
    for p in dry:
        picked.setdefault(p.orbit, [])
        if len(picked[p.orbit]) < 2:
            picked[p.orbit].append(p)
    chosen = [p for ps in picked.values() for p in ps]
    print("dry-season passes:", [(p.date, p.orbit) for p in chosen], flush=True)

    def fetch(p):
        f = cache / f"{p.id}.npy"
        if not f.exists():
            t0 = time.time()
            np.save(f, read_area(p, ev["bounds"]))
            print(f"  downloaded {p.date} ({time.time() - t0:.0f}s)", flush=True)

    with ThreadPoolExecutor(3) as pool:
        list(pool.map(fetch, chosen))

    model, settings = load_model(args.model)
    threshold = threshold_of(settings)
    normal = {}
    for p in chosen:
        w = np.nan_to_num(water_probability(model, settings, np.load(cache / f"{p.id}.npy")), nan=0) > threshold
        normal[p.orbit] = normal.get(p.orbit, np.zeros_like(w)) | w
        print(f"  {p.date} orbit {p.orbit}: water {100 * w.mean():.1f}% of area", flush=True)

    for r in meta["passes"]:
        if r["orbit"] in normal:
            water = np.load(products / f"{r['pass']}.water.npy")
            new = water & ~normal[r["orbit"]]
            np.save(products / f"{r['pass']}.newdry.npy", new)
            r["newWaterPctDryBaseline"] = round(100 * new.mean(), 2)
    (out / "passes.json").write_text(json.dumps(meta, indent=2))
    print("\nnew water against the dry season, share of the area:")
    for r in meta["passes"]:
        n = r.get("newWaterPctDryBaseline")
        print(f"  {r['date']}  orbit {r['orbit']:3}  " + ("-" if n is None else f"{n:5.1f}%  {'#' * int(n)}"))


if __name__ == "__main__":
    main()
