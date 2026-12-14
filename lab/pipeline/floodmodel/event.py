"""Run the model over a real flood, pass by pass: the heart of the "Run demo" replay.

For every radar pass in the date range: read the area (cached on disk after the first time), find water with
our model, and measure how much of the area is water. "New water" is water that was not there on the dry
baseline pass, so rivers, ponds and already-wet paddy are not counted as flood.

    python -m floodmodel.event feni-2024-08 [--model unet-resnet34-tta]     (run from lab/pipeline)

Without --model, the model named in data/models/CURRENT.txt is used (or the first model, unet-resnet34).
Results of the first model go to runs/<event>/ as before; any other model writes to runs/<event>--<model>/
(and its water maps to data/cache/<event>/<model>/), so results of different models never overwrite each other.
The downloaded radar itself is shared by all models.
"""

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from .data import LAB
from .infer import load_model, overlay_png, threshold_of, water_probability
from .models import resolve
from .scenes import find_passes, read_area

EVENTS = {
    # Feni, August 2024: extreme rain and upstream water from 20-21 August; the worst flood there in decades.
    "feni-2024-08": {
        "name": "Feni, August 2024",
        "bounds": (91.30, 22.90, 91.55, 23.25),
        "start": "2024-08-01",
        "end": "2024-09-15",
        "baseline_before": "2024-08-19",  # the last passes before the water rose are the dry baseline
    },
}

CACHE = LAB / "data" / "cache"
RUNS = LAB / "pipeline" / "runs"
ORIGINAL = "unet-resnet34"


def model_name(arg=None) -> str:
    """The model's name from --model, or from CURRENT.txt, or the first model."""
    return resolve(arg).stem


def run_paths(key: str, name: str):
    """(results folder, folder for water maps) for an event and a model; see the note at the top."""
    if name == ORIGINAL:
        return RUNS / key, CACHE / key
    return RUNS / f"{key}--{name}", CACHE / key / name


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("key", nargs="?", default="feni-2024-08")
    ap.add_argument("--model", default=None)
    args = ap.parse_args()
    key = args.key
    ev = EVENTS[key]
    name = model_name(args.model)
    out, products = run_paths(key, name)
    (out / "overlays").mkdir(parents=True, exist_ok=True)
    cache = CACHE / key  # radar, shared by every model
    cache.mkdir(parents=True, exist_ok=True)
    products.mkdir(parents=True, exist_ok=True)

    model, settings = load_model(args.model)
    threshold = threshold_of(settings)
    print(f"model {name} (threshold {threshold}, TTA {settings['tta']})", flush=True)
    passes = find_passes(ev["bounds"], ev["start"], ev["end"])
    print(f"{len(passes)} passes over {ev['name']}", flush=True)

    # download the passes not cached yet, 3 at a time (the wait is mostly the network)
    missing = [p for p in passes if not (cache / f"{p.id}.npy").exists()]

    def fetch(p):
        t0 = time.time()
        np.save(cache / f"{p.id}.npy", read_area(p, ev["bounds"]))
        print(f"  downloaded {p.date} ({time.time() - t0:.0f}s)", flush=True)

    with ThreadPoolExecutor(3) as pool:
        list(pool.map(fetch, missing))

    water_by_date, rows = {}, []
    for p in passes:
        t0 = time.time()
        radar = np.load(cache / f"{p.id}.npy")
        fetched = 0.0
        prob = water_probability(model, settings, radar)
        valid = np.isfinite(prob)
        water = np.nan_to_num(prob, nan=0) > threshold
        np.save(products / f"{p.id}.water.npy", water)
        # several passes on one day (rare) keep the later one
        water_by_date[p.date] = (p, water, valid)
        rows.append({"date": p.date, "pass": p.id, "direction": p.direction, "orbit": p.orbit,
                     "validPct": round(100 * valid.mean(), 2), "waterPct": round(100 * water[valid].mean(), 2),
                     "seconds": round(time.time() - t0, 1), "fetchSeconds": round(fetched, 1)})
        print(f"{p.date} {p.direction:10} orbit {p.orbit:3}  water {rows[-1]['waterPct']:5.1f}% of area  "
              f"(valid {rows[-1]['validPct']:.0f}%, {rows[-1]['seconds']}s)", flush=True)

    # Normal water (rivers, ponds, already-wet paddy) is worked out PER ORBIT TRACK: each track sees the land from
    # a different angle, so wet fields look darker on some tracks than on others. A pass is only compared with
    # earlier passes from its own track, before the flood.
    normal_by_orbit = {}
    for d, (p, w, _) in water_by_date.items():
        if d <= ev["baseline_before"]:
            normal_by_orbit[p.orbit] = normal_by_orbit.get(p.orbit, np.zeros_like(w)) | w
    for r in rows:
        p, water, valid = water_by_date[r["date"]]
        normal = normal_by_orbit.get(p.orbit)
        if normal is None:  # no dry pass from this track: cannot tell new water from normal water
            r["newWaterPct"] = None
            continue
        new = water & ~normal
        r["newWaterPct"] = round(100 * new[valid].mean(), 2)
        np.save(products / f"{p.id}.new.npy", new)
        overlay_png(new, out / "overlays" / f"{r['date']}.png")
    for orbit, normal in normal_by_orbit.items():
        np.save(products / f"normal-water-orbit{orbit}.npy", normal)

    (out / "passes.json").write_text(json.dumps({"event": key, "model": name, **{k: ev[k] for k in ("name", "bounds", "start", "end", "baseline_before")}, "passes": rows}, indent=2))
    print("\nnew water (not there before the flood), share of the area:")
    for r in rows:
        n = r["newWaterPct"]
        print(f"  {r['date']}  orbit {r['orbit']:3}  " + ("  no dry pass from this track" if n is None else f"{n:5.1f}%  {'#' * int(n)}"))


if __name__ == "__main__":
    main()
