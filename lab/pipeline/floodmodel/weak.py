"""Step C: the weakly-labelled Sen1Floods11 chips, made ready for pre-training.

The weak set has 4,384 more radar chips (S1Weak) from the same 11 flood events, with labels made by machines:
  S2IndexLabelWeak  from Sentinel-2 optical water indices (NOT from radar, so the model cannot just copy a radar rule)
  S1OtsuLabelWeak   from an Otsu threshold on the radar itself

Keeping the final check honest, before anything is used:
  - a weak chip with the same chip ID as a validation, test or Bolivia chip is dropped;
  - EVERY Bolivia chip is dropped, so Bolivia stays "a country never seen in training".
  The counts are written to results/experiments/weak-overlap.json.

The kept chips are packed into memory-mapped files (radar as 16-bit floats, labels as 8-bit) in
data/sen1floods11/weak-cache/, so training can read random batches quickly without loading 9 GB into memory.

    python -m floodmodel.weak          (run once, after download_sen1floods11.py --weak)
"""

import json
from pathlib import Path

import numpy as np
import rasterio

from .data import DATA, LAB, chip_names

CACHE = DATA / "weak-cache"
REPORT = LAB / "pipeline" / "results" / "experiments" / "weak-overlap.json"
LABELS = {"s2": "S2IndexLabelWeak", "otsu": "S1OtsuLabelWeak"}


def chip_id(path: Path) -> str:
    """'Bolivia_103757_S1Weak.tif' -> 'Bolivia_103757' (country and chip number)."""
    return "_".join(path.stem.split("_")[:2])


def read_label(path: Path) -> np.ndarray:
    with rasterio.open(path) as r:
        a = r.read(1)
    out = np.full(a.shape, -1, np.int8)  # anything other than 0 / 1 counts as "no label"
    out[a == 0] = 0
    out[a == 1] = 1
    return out


def prepare():
    hand = {s: set(chip_names(s)) for s in ("train", "valid", "test", "bolivia")}
    held_out = hand["valid"] | hand["test"] | hand["bolivia"]
    files = sorted((DATA / "S1Weak").glob("*.tif"))
    ids = [chip_id(f) for f in files]
    report = {
        "weak_chips_found": len(files),
        "same_id_as_valid": sorted(i for i in ids if i in hand["valid"]),
        "same_id_as_test": sorted(i for i in ids if i in hand["test"]),
        "same_id_as_bolivia_split": sorted(i for i in ids if i in hand["bolivia"]),
        "same_id_as_train (kept)": len([i for i in ids if i in hand["train"]]),
        "bolivia_chips_dropped": len([i for i in ids if i.startswith("Bolivia_")]),
    }
    keep = [(f, i) for f, i in zip(files, ids) if i not in held_out and not i.startswith("Bolivia_")]
    missing = [i for f, i in keep if not all((DATA / LABELS[k] / f"{i}_{LABELS[k]}.tif").exists() for k in LABELS)]
    keep = [(f, i) for f, i in keep if i not in set(missing)]
    report["dropped_missing_label_file"] = missing
    report["kept"] = len(keep)
    print({k: (v if isinstance(v, int) else len(v)) for k, v in report.items()}, flush=True)

    CACHE.mkdir(parents=True, exist_ok=True)
    n = len(keep)
    radar = np.lib.format.open_memmap(CACHE / "radar.f16.npy", mode="w+", dtype=np.float16, shape=(n, 2, 512, 512))
    labels = {k: np.lib.format.open_memmap(CACHE / f"{k}.i8.npy", mode="w+", dtype=np.int8, shape=(n, 512, 512)) for k in LABELS}
    water_share = {k: [0, 0] for k in LABELS}
    for j, (f, i) in enumerate(keep):
        with rasterio.open(f) as r:
            x = r.read().astype(np.float32)[:2]
        gap = ~np.isfinite(x).all(axis=0)
        radar[j] = x.astype(np.float16)
        for k, folder in LABELS.items():
            y = read_label(DATA / folder / f"{i}_{folder}.tif")
            y[gap] = -1
            labels[k][j] = y
            water_share[k][0] += int((y == 1).sum())
            water_share[k][1] += int((y >= 0).sum())
        if (j + 1) % 500 == 0:
            print(f"  {j + 1}/{n}", flush=True)
    radar.flush()
    for a in labels.values():
        a.flush()
    report["water_share_of_labelled_pixels"] = {k: round(w / max(t, 1), 4) for k, (w, t) in water_share.items()}
    (CACHE / "names.json").write_text(json.dumps([i for _, i in keep]))
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, indent=2))
    print("weak chips ready:", n, report["water_share_of_labelled_pixels"], flush=True)


def open_weak(label_kind: str):
    """(radar memmap (N, 2, 512, 512) float16 dB, labels memmap (N, 512, 512) int8) for 's2' or 'otsu'."""
    return np.load(CACHE / "radar.f16.npy", mmap_mode="r"), np.load(CACHE / f"{label_kind}.i8.npy", mmap_mode="r")


def footprint_check():
    """A stricter check than chip IDs: does any KEPT weak chip cover the same ground as a validation, test or
    Bolivia chip? Compares the chips' map footprints; the result is added to weak-overlap.json."""
    def bounds(path):
        with rasterio.open(path) as r:
            return r.bounds

    held = {s: [bounds(DATA / "S1Hand" / f"{n}_S1Hand.tif") for n in chip_names(s)] for s in ("valid", "test", "bolivia")}
    kept = json.loads((CACHE / "names.json").read_text())
    hits = {s: [] for s in held}
    for name in kept:
        b = bounds(DATA / "S1Weak" / f"{name}_S1Weak.tif")
        area = (b.right - b.left) * (b.top - b.bottom)
        for s, boxes in held.items():
            for h in boxes:
                w = min(b.right, h.right) - max(b.left, h.left)
                t = min(b.top, h.top) - max(b.bottom, h.bottom)
                if w > 0 and t > 0 and w * t > 0.01 * area:  # more than 1% of the chip shared
                    hits[s].append(name)
                    break
    report = json.loads(REPORT.read_text())
    report["kept_chips_sharing_over_1pct_ground_with"] = {s: len(set(v)) for s, v in hits.items()}
    report["kept_chips_sharing_ground_names"] = {s: sorted(set(v)) for s, v in hits.items()}
    REPORT.write_text(json.dumps(report, indent=2))
    print("kept weak chips sharing ground with:", report["kept_chips_sharing_over_1pct_ground_with"])
    return hits


if __name__ == "__main__":
    import sys

    footprint_check() if sys.argv[1:] == ["check"] else prepare()
