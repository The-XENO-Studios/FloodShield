"""The two classic, non-AI ways to find water in radar, as the numbers our model must beat.

1. Fixed threshold: water is dark in radar, so a pixel is water when VV is below a threshold.
   The threshold is chosen on the TRAINING chips only (the one with the best IoU), then tested on unseen chips.
2. Otsu: picks a threshold separately for every chip from its own histogram, with no training at all.

    python -m floodmodel.baseline        (run from lab/pipeline)
"""

import json

import numpy as np
from skimage.filters import threshold_otsu

from .data import LAB, load_split
from .metrics import Score, score

OUT = LAB / "pipeline" / "results"


def fixed(radar: np.ndarray, t: float) -> np.ndarray:
    return np.nan_to_num(radar[:, 0], nan=0.0) < t


def otsu(radar: np.ndarray) -> np.ndarray:
    preds = []
    for chip in radar:
        vv = chip[0]
        ok = np.isfinite(vv)
        t = threshold_otsu(vv[ok]) if ok.sum() > 100 and np.ptp(vv[ok]) > 0 else -np.inf
        preds.append(np.where(ok, vv, 0) < t)
    return np.stack(preds)


def main():
    _, train_x, train_y = load_split("train")
    # choose the threshold on training chips only
    grid = np.arange(-26.0, -9.75, 0.25)
    tuned = [(t, score(fixed(train_x, t), train_y)["iou"]) for t in grid]
    best_t, best_iou = max(tuned, key=lambda p: p[1])
    print(f"fixed threshold chosen on train: VV < {best_t:.2f} dB (train IoU {best_iou:.3f})")

    results = {"fixed_threshold_db": float(best_t), "scores": []}
    for split in ("test", "bolivia"):
        _, x, y = load_split(split)
        for model, pred in (("threshold-vv", fixed(x, best_t)), ("otsu-vv", otsu(x))):
            r = score(pred, y)
            results["scores"].append({"model": model, "testSet": f"sen1floods11-{split}", **r})
            print(f"{split:8} {model:22} IoU {r['iou']:.3f}  F1 {r['f1']:.3f}  P {r['precision']:.3f}  R {r['recall']:.3f}")

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "baseline.json").write_text(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
