"""Shared by the external checks: the Feni grid, UNOSAT's map on that grid, and one scoring routine.

Every system (ours, GFM, IBM's model) is scored against UNOSAT on the SAME pixels:
inside UNOSAT's analysed area, where our radar has data on the passes used, and where the other system
says it could look (for GFM: not "no data" and not in its exclusion mask). That keeps the comparison fair.
"""

import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject

from floodmodel.event import CACHE, EVENTS, RUNS
from floodmodel.metrics import Score
from floodmodel.reference import EXTENT, WINDOWS, to_mask

LAB = Path(__file__).resolve().parents[2]
EXT = LAB / "data" / "external"
UNOSAT = LAB / "data" / "reference" / "FL20240825BGD" / "FL20240825BGD.gdb"
OUT = RUNS / "external"
KEY = "feni-2024-08"


def grid():
    """(bounds, shape, transform) of the Feni grid our model writes its maps on."""
    meta = json.loads((RUNS / KEY / "passes.json").read_text())
    shape = np.load(CACHE / KEY / f"{meta['passes'][0]['pass']}.water.npy").shape
    bounds = EVENTS[KEY]["bounds"]
    return bounds, shape, from_bounds(*bounds, shape[1], shape[0])


def passes():
    return json.loads((RUNS / KEY / "passes.json").read_text())["passes"]


def radar_ok(pass_id):
    return np.isfinite(np.load(CACHE / KEY / f"{pass_id}.npy")).all(axis=0)


def ours(window, kind="newdry"):
    """Our first model's new water over a UNOSAT window: (flood mask, valid mask, dates used)."""
    first, last = window
    _, shape, _ = grid()
    flood, valid, used = np.zeros(shape, bool), np.ones(shape, bool), []
    for r in passes():
        f = CACHE / KEY / f"{r['pass']}.{kind}.npy"
        if first <= r["date"] <= last and f.exists():
            ok = radar_ok(r["pass"])
            flood |= np.load(f) & ok
            valid &= ok
            used.append(r["date"])
    return flood, valid, used


def to_grid(src_path, band=1, resampling=Resampling.nearest, nodata=None):
    """Any GeoTIFF reprojected onto the Feni grid (float32, NaN outside the file or on its nodata)."""
    bounds, shape, transform = grid()
    out = np.full(shape, np.nan, np.float32)
    with rasterio.open(src_path) as src:
        nd = src.nodata if nodata is None else nodata
        data = src.read(band).astype(np.float32)
        if nd is not None:
            data[data == nd] = np.nan
        reproject(data, out, src_transform=src.transform, src_crs=src.crs, src_nodata=np.nan,
                  dst_transform=transform, dst_crs="EPSG:4326", dst_nodata=np.nan, resampling=resampling)
    return out


def score(pred, ref, valid):
    s = Score().add(pred, np.where(valid, ref.astype(np.int8), -1)).result()
    return {
        "floodPct": round(100 * pred[valid].mean(), 2),
        "unosatFloodPct": round(100 * ref[valid].mean(), 2),
        "pixels": int(valid.sum()),
        **{k: round(v, 4) for k, v in s.items() if k in ("iou", "f1", "precision", "recall")},
    }


def unosat(layer):
    bounds, shape, _ = grid()
    analysed, _ = to_mask(str(UNOSAT), EXTENT, bounds, shape)
    ref, _ = to_mask(str(UNOSAT), layer, bounds, shape)
    return analysed, ref
