"""Radar-history check on top of IBM's flood map, Sylhet June 2024 validation (not adopted; kept for the record).

A flagged pixel (IBM probability > 0.95, minus GFM normal water) is dropped if its VV was already dark (< -18 dB) on
at least N radar passes between 21 and 6 days before the event ("already wet before": gradual filling, not a flood).
Variants fixed in advance: N = 1 or 2. Uses the radar history cached by external/episode.py (valid-blockNN).

Result (9 Dec 2026): none IoU 0.540 | N>=2 IoU 0.554 (P 0.604, R 0.870) | N>=1 IoU 0.423. Not adopted: the gain is
small and one pass of difference destroys a quarter of the real flood; Sylhet in June is haor filling, not paddy.

    .venv-tt\\Scripts\\python.exe -m external.history_check
"""

import datetime as dt
import json

import numpy as np

from .episode import STORE
from .ibm_finetune import DATA, Block, counts, summary

VARIANTS = {"none": None, "dark>=1": 1, "dark>=2": 2}


def main():
    acc = {v: np.zeros(3, np.int64) for v in VARIANTS}
    for d in sorted(p for p in DATA.glob("sylhet-2024-06/block*") if p.is_dir()):
        meta = json.loads(str(np.load(d / "meta.npy")))
        b = Block(d)
        label = np.asarray(b.label)
        series = {dt.date.fromisoformat(f.stem[3:]): f for f in (STORE / f"valid-{d.name}").glob("s1_*.npy")}
        preds = {v: np.zeros(label.shape, bool) for v in VARIANTS}
        valid = np.ones(label.shape, bool)
        for k in range(b.n):
            E = dt.date.fromisoformat(meta["dates"][k]["event"])
            prob = np.load(d / f"ibm_base_prob_{k}.npy").astype(np.float32)
            nw = np.load(d / f"gfm_normal_{k}.npy")[0].astype(bool)
            valid &= np.isfinite(np.load(d / f"s1_{k}.npy", mmap_mode="r")[:, 2]).all(0)
            flag = (prob > 0.95) & ~nw
            dark = np.zeros(label.shape, np.int8)
            for day, f in series.items():
                if -21 <= (day - E).days <= -6:
                    dark += (np.load(f)[0].astype(np.float32) < -18).astype(np.int8)
            for v, n in VARIANTS.items():
                preds[v] |= flag if n is None else flag & (dark < n)
        for v in VARIANTS:
            acc[v] += counts(preds[v], label, valid)
    for v, c in acc.items():
        s = summary(c)
        print(f"{v:9} IoU {s['iou']:.3f}  P {s['precision']:.3f}  R {s['recall']:.3f}")


if __name__ == "__main__":
    main()
