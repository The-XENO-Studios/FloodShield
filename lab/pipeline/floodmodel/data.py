"""Loading Sen1Floods11 hand-labelled chips.

Each chip is 512 x 512 pixels (about 10 m each) with two Sentinel-1 bands, VV and VH, in decibels.
Labels: 1 water, 0 not water, -1 no data. Radar gaps (NaN) are also treated as no data.
"""

import csv
import os
from pathlib import Path

import numpy as np
import rasterio

LAB = Path(__file__).resolve().parents[2]
DATA = Path(os.environ.get("SEN1FLOODS11", LAB / "data" / "sen1floods11"))
SPLITS = {"train": "flood_train_data.csv", "valid": "flood_valid_data.csv", "test": "flood_test_data.csv", "bolivia": "flood_bolivia_data.csv"}

# Radar values outside this range are noise or edge effects; clipping keeps the inputs stable.
CLIP_DB = {"VV": (-30.0, 5.0), "VH": (-40.0, 0.0)}


def chip_names(split: str) -> list[str]:
    with open(DATA / "splits" / SPLITS[split], newline="") as f:
        return [row[0].replace("_S1Hand.tif", "") for row in csv.reader(f) if row]


def load_chip(name: str):
    """Returns radar (2, H, W) float32 in dB with NaN for gaps, and label (H, W) int8 with -1 for no data."""
    with rasterio.open(DATA / "S1Hand" / f"{name}_S1Hand.tif") as r:
        radar = r.read().astype(np.float32)
    with rasterio.open(DATA / "LabelHand" / f"{name}_LabelHand.tif") as r:
        label = r.read(1).astype(np.int8)
    label[~np.isfinite(radar).all(axis=0)] = -1
    return radar, label


def load_split(split: str):
    names = chip_names(split)
    pairs = [load_chip(n) for n in names]
    return names, np.stack([p[0] for p in pairs]), np.stack([p[1] for p in pairs])


def clip(radar: np.ndarray) -> np.ndarray:
    """Works on one chip (2, H, W) or a stack (N, 2, H, W): the band axis is third from the end."""
    out = radar.copy()
    out[..., 0, :, :] = np.clip(out[..., 0, :, :], *CLIP_DB["VV"])
    out[..., 1, :, :] = np.clip(out[..., 1, :, :], *CLIP_DB["VH"])
    return out


# The model's input channels, made from the two radar bands (after clipping).
#   vv, vh   the bands themselves
#   diff     VV minus VH in dB. Because dB is a log scale, this is the same as the VV/VH ratio on a log
#            scale (the "cross-polarisation ratio"); a plain ratio of two dB numbers would mean nothing.
DEFAULT_INPUTS = ("vv", "vh")


def features(radar: np.ndarray, inputs=DEFAULT_INPUTS) -> np.ndarray:
    """Clipped radar (..., 2, H, W) -> the chosen input channels (..., C, H, W); NaN gaps stay NaN."""
    c = clip(radar)
    vv, vh = c[..., 0, :, :], c[..., 1, :, :]
    make = {"vv": lambda: vv, "vh": lambda: vh, "diff": lambda: vv - vh}
    return np.stack([make[name]() for name in inputs], axis=-3).astype(np.float32)


def band_stats(radar: np.ndarray, label: np.ndarray, inputs=DEFAULT_INPUTS):
    """Mean and standard deviation of each input channel over valid training pixels (computed here, not copied from elsewhere)."""
    c = features(radar, inputs)
    valid = label >= 0
    return [(float(c[..., b, :, :][valid].mean()), float(c[..., b, :, :][valid].std())) for b in range(len(inputs))]


def normalise(radar: np.ndarray, stats, inputs=DEFAULT_INPUTS) -> np.ndarray:
    """Clip, make the input channels, scale each to mean 0 / std 1, and set radar gaps to 0."""
    c = features(radar, inputs)
    for b, (mean, std) in enumerate(stats):
        c[..., b, :, :] = (c[..., b, :, :] - mean) / std
    return np.nan_to_num(c, nan=0.0)
