"""Compare our flood map with UNOSAT's (FL20240825BGD) over the same area and dates.

UNOSAT's map is another organisation's satellite analysis, not ground truth, so the result is reported as
AGREEMENT with that map. Only pixels inside UNOSAT's analysed area and with valid radar on our side are counted.
Both maps leave out normal water (rivers, ponds) where they can.

    python -m floodmodel.reference feni-2024-08 <path to FL20240825BGD.gdb> [new|newdry] [--model unet-resnet34-tta]
"""

import argparse
import json

import numpy as np
import pyogrio
from rasterio.features import rasterize
from rasterio.transform import from_bounds

from .event import CACHE, EVENTS, model_name, run_paths
from .metrics import Score

# UNOSAT layer -> the dates it covers
WINDOWS = {
    "S1_20240818_20240826_FloodExtent_Bangladesh": ("2024-08-18", "2024-08-26"),
    "S1_20240828_20240904_FloodExtent_Bangladesh": ("2024-08-28", "2024-09-04"),
}
EXTENT = "AnalysisExtent_Bangladesh"


def to_mask(path, layer, bounds, shape):
    gdf = pyogrio.read_dataframe(path, layer=layer, bbox=bounds)
    if gdf.crs and gdf.crs.to_epsg() != 4326:
        gdf = gdf.to_crs(4326)
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty]
    if gdf.empty:
        return np.zeros(shape, bool), 0
    transform = from_bounds(*bounds, shape[1], shape[0])
    return rasterize(((g, 1) for g in gdf.geometry), out_shape=shape, transform=transform, fill=0, dtype="uint8").astype(bool), len(gdf)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("key")
    ap.add_argument("path")
    # "new" = normal water from just before the flood; "newdry" = normal water from the dry season
    ap.add_argument("kind", nargs="?", default="new", choices=["new", "newdry"])
    ap.add_argument("--model", default=None)
    args = ap.parse_args()
    key, path, kind = args.key, args.path, args.kind
    ev = EVENTS[key]
    name = model_name(args.model)
    out, products = run_paths(key, name)
    meta = json.loads((out / "passes.json").read_text())
    shape = np.load(products / f"{meta['passes'][0]['pass']}.water.npy").shape
    analysed, _ = to_mask(path, EXTENT, ev["bounds"], shape)

    results = []
    for layer, (first, last) in WINDOWS.items():
        ours = np.zeros(shape, bool)
        valid = analysed.copy()
        used = []
        for r in meta["passes"]:
            new_file = products / f"{r['pass']}.{kind}.npy"  # new water, each pass against its own orbit track
            if first <= r["date"] <= last and new_file.exists():
                radar_ok = np.isfinite(np.load(CACHE / key / f"{r['pass']}.npy")).all(axis=0)
                ours |= np.load(new_file) & radar_ok
                valid &= radar_ok
                used.append(r["date"])
        ref, polygons = to_mask(path, layer, ev["bounds"], shape)
        s = Score().add(ours, np.where(valid, ref.astype(np.int8), -1)).result()
        results.append({
            "unosatLayer": layer, "window": [first, last], "ourPasses": used, "unosatPolygons": polygons,
            "analysedPctOfArea": round(100 * analysed.mean(), 1),
            "ourFloodPct": round(100 * ours[valid].mean(), 2), "unosatFloodPct": round(100 * ref[valid].mean(), 2),
            **{k: round(v, 4) for k, v in s.items()},
        })
        r = results[-1]
        print(f"{first}..{last}  our passes {used}  flood: ours {r['ourFloodPct']}% / UNOSAT {r['unosatFloodPct']}%  "
              f"IoU {r['iou']:.3f}  F1 {r['f1']:.3f}  P {r['precision']:.3f}  R {r['recall']:.3f}")

    baseline = {"new": "pre-flood passes, same orbit", "newdry": "dry season (Feb-Mar), same orbit"}[kind]
    (out / f"unosat-agreement-{kind}.json").write_text(
        json.dumps({"event": key, "model": name, "reference": "UNOSAT FL20240825BGD (CC BY-SA)", "normalWater": baseline, "results": results}, indent=2)
    )


if __name__ == "__main__":
    main()
