"""Evaluating trained models: the validation study (Step B) and the one-time final check.

1. Validation study (allowed as often as we like; the validation chips are for making choices):
       python -m floodmodel.evaluate valid a-base-s1 a-base-s2 a-base-s3
   For each model: validation IoU with and without test-time augmentation (TTA: average over the 8
   flips/turns), and the water threshold that gives the best validation IoU (instead of 0.5).
   Writes results/experiments/<model>.valid-eval.json.

2. Make a candidate model file with chosen settings (a NEW file; the source is never changed):
       python -m floodmodel.evaluate save unet-resnet34-tta --from unet-resnet34 --tta [--threshold auto|0.45]
       python -m floodmodel.evaluate save b-ens3 --from a-base-s1 a-base-s2 a-base-s3     (ensemble: average of 3)
   "auto" takes the threshold chosen on validation in step 1 (never on test).

3. Final check, ONCE per finished candidate, for the report (test, Bolivia), plus speed:
       python -m floodmodel.evaluate final unet-resnet34-tta
   Writes results/final/<model>.json; compare.py puts it into metrics.json and comparison.md.
"""

import argparse
import json
import time

import numpy as np
import torch

from .data import LAB, load_split, normalise
from .metrics import score
from .models import MODELS, load, predict, settings_of

RESULTS = LAB / "pipeline" / "results"
EXPERIMENTS = RESULTS / "experiments"
FINAL = RESULTS / "final"
THRESHOLDS = np.round(np.arange(0.20, 0.801, 0.025), 3)
FENI_CACHE = LAB / "data" / "cache" / "feni-2024-08"


def scores_at(prob, labels, thresholds):
    """Validation scores at each threshold, counted over all valid pixels (fast: one histogram per class)."""
    valid = labels >= 0
    p, t = prob[valid], labels[valid] == 1
    out = {}
    for th in thresholds:
        w = p > th
        tp, fp, fn = int(np.sum(w & t)), int(np.sum(w & ~t)), int(np.sum(~w & t))
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        out[float(th)] = {"iou": tp / (tp + fp + fn), "precision": prec, "recall": rec,
                          "f1": 2 * prec * rec / (prec + rec) if prec + rec else 0.0}
    return out


def valid_study(names):
    _, raw, y = load_split("valid")
    for name in names:
        model, s = load(MODELS / f"{name}.pt")
        x = normalise(raw, s["stats"], s["inputs"])
        rec = {"model": name}
        for tta in (False, True):
            t0 = time.time()
            prob = predict(model, x, tta=tta)
            sec = time.time() - t0
            table = scores_at(prob, y, THRESHOLDS)
            best_t = max(table, key=lambda t: table[t]["iou"])
            key = "tta" if tta else "plain"
            rec[key] = {"at_0.5": table[0.5], "best_threshold": best_t, "at_best": table[best_t], "seconds_valid": round(sec, 2)}
            print(f"{name:28} {key:5}  IoU@0.5 {table[0.5]['iou']:.4f}  best threshold {best_t:.3f} -> IoU {table[best_t]['iou']:.4f}  "
                  f"(P {table[best_t]['precision']:.3f} R {table[best_t]['recall']:.3f})  {sec:.1f}s", flush=True)
        rec["thresholds"] = {str(k): v for k, v in table.items()}  # the TTA sweep, for reference
        EXPERIMENTS.mkdir(parents=True, exist_ok=True)
        (EXPERIMENTS / f"{name}.valid-eval.json").write_text(json.dumps(rec, indent=2))


def save_candidate(new, sources, tta, threshold):
    out = MODELS / f"{new}.pt"
    if out.exists():
        raise SystemExit(f"{out} already exists (models are never overwritten)")
    ckpts = [torch.load(MODELS / f"{n}.pt", map_location="cpu", weights_only=False) for n in sources]
    s = settings_of(ckpts[0])
    for c in ckpts[1:]:
        if settings_of(c)["arch"] != s["arch"] or settings_of(c)["inputs"] != s["inputs"]:
            raise SystemExit("an ensemble needs members of the same kind")
    if threshold == "auto":  # chosen on validation in the study above, never on test
        if len(sources) > 1:
            raise SystemExit("for an ensemble, run the validation study on the saved ensemble first, then save again with that threshold")
        ev = json.loads((EXPERIMENTS / f"{sources[0]}.valid-eval.json").read_text())
        threshold = ev["tta" if tta else "plain"]["best_threshold"]
    threshold = float(threshold) if threshold is not None else 0.5
    ck = {"stats": s["stats"], "inputs": s["inputs"], "arch": s["arch"], "threshold": threshold, "tta": tta,
          "name": new, "made_from": list(sources)}
    if len(ckpts) == 1:
        ck["state"] = ckpts[0]["state"]
    else:
        ck["members"] = [c["state"] for c in ckpts]
    torch.save(ck, out)
    print(f"saved {out.name}: from {sources}, TTA {tta}, threshold {threshold}")


def timing(model, s):
    """Seconds for the model alone (radar already on disk) on the whole Feni area and on a 3 x 3 km plot."""
    from .infer import water_probability

    passes = sorted(p for p in FENI_CACHE.glob("*.npy") if "." not in p.stem)
    radar = np.load(passes[0])
    plot = radar[:, 1000:1334, 1000:1334]  # 334 x 334 pixels of ~10 m = about 3 x 3 km
    water_probability(model, s, plot)  # warm-up (first GPU call is slow)
    torch.cuda.synchronize()
    out = {}
    for label, area in (("feni_25x39km", radar), ("plot_3x3km", plot)):
        runs = []
        for _ in range(3):
            t0 = time.time()
            water_probability(model, s, area)
            torch.cuda.synchronize()
            runs.append(time.time() - t0)
        out[label] = {"seconds": round(float(np.median(runs)), 3), "pixels": list(area.shape[1:])}
    return out


def final(name):
    """The one-time check: validation (for the record), test and Bolivia, with the model's own settings."""
    model, s = load(MODELS / f"{name}.pt")
    rec = {"model": name, "settings": {k: s[k] for k in ("arch", "inputs", "threshold", "tta")}, "scores": []}
    for split in ("valid", "test", "bolivia"):
        _, raw, y = load_split(split)
        prob = predict(model, normalise(raw, s["stats"], s["inputs"]), tta=s["tta"])
        r = score(prob > s["threshold"], y)
        entry = {"model": name, "testSet": f"sen1floods11-{split}", **r}
        if split == "valid":
            rec["valid"] = entry
        else:
            rec["scores"].append(entry)
        print(f"{split:8} {name:28} IoU {r['iou']:.4f}  F1 {r['f1']:.4f}  P {r['precision']:.4f}  R {r['recall']:.4f}", flush=True)
    rec["timing"] = timing(model, s)
    print("speed (model only):", rec["timing"], flush=True)
    FINAL.mkdir(parents=True, exist_ok=True)
    (FINAL / f"{name}.json").write_text(json.dumps(rec, indent=2))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    v = sub.add_parser("valid")
    v.add_argument("models", nargs="+")
    sv = sub.add_parser("save")
    sv.add_argument("new")
    sv.add_argument("--from", dest="sources", nargs="+", required=True)
    sv.add_argument("--tta", action="store_true")
    sv.add_argument("--threshold", default=None)
    f = sub.add_parser("final")
    f.add_argument("models", nargs="+")
    a = ap.parse_args()
    if a.cmd == "valid":
        valid_study(a.models)
    elif a.cmd == "save":
        save_candidate(a.new, a.sources, a.tta, a.threshold)
    else:
        for m in a.models:
            final(m)


if __name__ == "__main__":
    main()
