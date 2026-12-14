"""Build a small Bangladesh flood dataset for adapting IBM-ESA TerraMind-base-Flood (runs in .venv-tt).

Labels: UNOSAT Sentinel-1 "FloodExtent" maps (flood water, normal water already removed), inside each map's
"AnalysisExtent". UNOSAT's maps are another organisation's model output, NOT ground truth: a model adapted to them
learns to agree with UNOSAT, and is reported that way.

Inputs per block, exactly like ImpactMesh (and like external/ibm_feni.py):
  radar  same-orbit Sentinel-1 RTC passes: ~E-30 days | ~E-12 days | E (the map's date) | ~E+12 days   (dB)
  optical the least-cloudy Sentinel-2 L2A day near each of those dates (raw values, 12 bands)
  DEM    Copernicus GLO-30
The SAME date rule is used for every event, including the later Feni check (no knowledge of when a flood began).

Blocks: 1024 x 1024 pixels on the ~10 m grid (about 10 x 10 km), half chosen where UNOSAT shows flood, half anywhere
in the analysed area. Nothing within 10 km of the Feni test area is used.

    python -m external.bgd_data            (builds every event below; resumes where it stopped)
"""

import datetime as dt
import json
import random
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import planetary_computer
import pyogrio
import pystac_client
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import Window, from_bounds as win_from_bounds
from shapely.geometry import box

from floodmodel.scenes import COLLECTION, PIXEL_DEG, STAC

from .ibm_model import S2_BANDS

LAB = Path(__file__).resolve().parents[2]
REF = LAB / "data" / "reference" / "bgd"
OUT = LAB / "data" / "external" / "bgd-flood"
FENI = (91.30, 22.90, 91.55, 23.25)
KEEP_OUT_DEG = 0.1  # about 10 km around the Feni test area
BLOCK = 1024

EVENTS = {
    # name: (gdb, flood layer, analysis-extent layer, radar date(s) of the map, split)
    "sylhet-2022-05-25": ("sylhet-2022-05-06/FL20220525BGD.gdb", "S1_20220525_FloodExtent_NE", "S1_20220525_AnalysisExtent_NE", ["2022-05-25"], "train"),
    "sylhet-2022-05-28": ("sylhet-2022-05-06/FL20220525BGD.gdb", "S1_20220528_FloodExtent_NE", "S1_20220528_AnalysisExtent_NE", ["2022-05-28"], "train"),
    "rangpur-2022-06-21": ("sylhet-2022-05-06/FL20220525BGD.gdb", "S1_20220621_FloodExtent_Rajshahi_Rangpur", "S1_20220621_AnalysisExtent_Rajshahi_Rangpur", ["2022-06-21"], "train"),
    "chattogram-2021-07-29": ("chattogram-2021-08/FL20210729BGD_gdb/FL20210729BGD.gdb", "S1_20210729_FloodExtent_Chittagong", "S1_20210729_AnalysisExtent_Chittagong", ["2021-07-29"], "train"),
    "chattogram-2021-08-08": ("chattogram-2021-08/FL20210729BGD_gdb/FL20210729BGD.gdb", "S1_20210808_FloodExtent_Chittagong", "S1_20210808_AnalysisExtent_Chittagong", ["2021-08-08"], "train"),
    "sylhet-2024-06": ("sylhet-2024-06/TC20240502BGD.gdb", "S1_20240619_20240622_FloodExtent_Sylhet", "S1_20240619_20240622_AnalysisExtent_Sylhet", ["2024-06-19", "2024-06-22"], "valid"),
}
BLOCKS_PER_EVENT = 8


def day(s):
    return dt.date.fromisoformat(s)


def shapes(gdb, layer):
    gdf = pyogrio.read_dataframe(str(REF / gdb), layer=layer)
    if gdf.crs and gdf.crs.to_epsg() != 4326:
        gdf = gdf.to_crs(4326)
    return gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty].geometry


def raster(geoms, bounds, shape):
    if len(geoms) == 0:
        return np.zeros(shape, bool)
    return rasterize(((g, 1) for g in geoms), out_shape=shape, transform=from_bounds(*bounds, shape[1], shape[0]),
                     fill=0, dtype="uint8").astype(bool)


def read_band(href, bounds, shape, nodata=None, db=False, tries=4):
    """One band for the area on the ~10 m grid. Retries: Planetary Computer reads sometimes arrive incomplete, and
    its signed links expire (about a day), so every retry asks for a freshly signed link."""
    for i in range(tries):
        try:
            return _read_band(href, bounds, shape, nodata, db)
        except rasterio.errors.RasterioIOError as e:
            if i == tries - 1:
                raise
            print(f"  read failed ({str(e)[:80]}), retrying with a fresh link", flush=True)
            time.sleep(3 * (i + 1))
            if "?" in href:
                planetary_computer.sign.cache_clear() if hasattr(planetary_computer.sign, "cache_clear") else None
                href = planetary_computer.sign(href.split("?", 1)[0])


def _read_band(href, bounds, shape, nodata=None, db=False):
    transform = from_bounds(*bounds, shape[1], shape[0])
    with rasterio.open(href) as src:
        native = transform_bounds("EPSG:4326", src.crs, *bounds, densify_pts=21)
        w = win_from_bounds(*native, transform=src.transform)
        col, row = int(np.floor(w.col_off)) - 2, int(np.floor(w.row_off)) - 2
        win = Window(col, row, int(np.ceil(w.width)) + 4, int(np.ceil(w.height)) + 4).intersection(Window(0, 0, src.width, src.height))
        data = src.read(1, window=win, out_dtype="float32")
        nd = src.nodata if nodata is None else nodata
        if nd is not None:
            data[data == nd] = np.nan
        out = np.full(shape, np.nan, np.float32)
        reproject(data, out, src_transform=src.window_transform(win), src_crs=src.crs, src_nodata=np.nan,
                  dst_transform=transform, dst_crs="EPSG:4326", dst_nodata=np.nan, resampling=Resampling.bilinear)
    if db:
        with np.errstate(divide="ignore", invalid="ignore"):
            out = 10 * np.log10(out)
        out[~np.isfinite(out)] = np.nan
    return out


def mosaic(items, asset, bounds, shape, **kw):
    out = np.full(shape, np.nan, np.float32)
    for it in items:
        if np.isfinite(out).all():
            break
        a = read_band(planetary_computer.sign(it.assets[asset].href), bounds, shape, **kw)
        out = np.where(np.isnan(out), a, out)
    return out


def radar_dates(catalog, bounds, event_date):
    """Same-orbit passes around the event: (pre-month, pre-event, event, post-event) lists of items, or None."""
    E = day(event_date)
    found = catalog.search(collections=[COLLECTION], bbox=list(bounds),
                           datetime=f"{E - dt.timedelta(days=50)}/{E + dt.timedelta(days=36)}").item_collection()
    on_day = [it for it in found if it.datetime.date() == E]
    if not on_day:
        return None
    orbit = on_day[0].properties["sat:relative_orbit"]
    same = [it for it in found if it.properties["sat:relative_orbit"] == orbit]
    by_day = {}
    for it in same:
        by_day.setdefault(it.datetime.date(), []).append(it)

    def nearest(target, lo, hi):
        cands = [d for d in by_day if lo <= (d - E).days <= hi]
        return min(cands, key=lambda d: abs((d - target).days)) if cands else None

    pre_m = nearest(E - dt.timedelta(days=30), -50, -18)
    pre_e = nearest(E - dt.timedelta(days=12), -17, -4)
    # Sentinel-1 has gaps (e.g. no pass on the same orbit for 3+ weeks after 19 June 2024 over Sylhet). If there is
    # no "after" pass within 36 days, the event pass is used again as the "after" date (recorded in the block's meta).
    post = nearest(E + dt.timedelta(days=12), 4, 36) or E
    if pre_e is None:
        return None
    pre_m = pre_m or pre_e  # same idea for a missing month-before pass (e.g. orbit 77 over Feni has no July 2024 pass)
    return [by_day[d] for d in (pre_m, pre_e, E, post)]


def s2_day(catalog, bounds, target, days):
    lo, hi = target - dt.timedelta(days=days), target + dt.timedelta(days=days)
    items = catalog.search(collections=["sentinel-2-l2a"], bbox=list(bounds), datetime=f"{lo}/{hi}").item_collection()
    by_day = {}
    for it in items:
        by_day.setdefault(it.datetime.date(), []).append(it)
    if not by_day:
        return None, []
    best = min(by_day, key=lambda d: (np.mean([i.properties.get("eo:cloud_cover", 100) for i in by_day[d]]), abs((d - target).days)))
    return best, by_day[best]


def pick_blocks(flood_geoms, extent_geoms, n, rng):
    """Block bounds inside the analysed area (checked on a coarse grid), half on flood, none near Feni."""
    ext = extent_geoms.union_all()
    fl = flood_geoms.union_all() if len(flood_geoms) else None
    size = BLOCK * PIXEL_DEG
    keep_out = box(FENI[0] - KEEP_OUT_DEG, FENI[1] - KEEP_OUT_DEG, FENI[2] + KEEP_OUT_DEG, FENI[3] + KEEP_OUT_DEG)
    minx, miny, maxx, maxy = ext.bounds
    picked, tries = [], 0
    while len(picked) < n and tries < 20000:
        tries += 1
        want_flood = len(picked) < n // 2 and fl is not None
        if want_flood:
            gx, gy = fl.bounds[0], fl.bounds[1]
            cx, cy = rng.uniform(gx, fl.bounds[2]), rng.uniform(gy, fl.bounds[3])
        else:
            cx, cy = rng.uniform(minx, maxx), rng.uniform(miny, maxy)
        b = box(cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2)
        if b.intersects(keep_out) or ext.intersection(b).area < 0.9 * b.area:
            continue
        if any(b.intersects(p) for p in picked):
            continue
        if want_flood and fl.intersection(b).area < 0.05 * b.area:
            continue
        picked.append(b)
    return [p.bounds for p in picked]


def build_block(catalog, name, i, bounds, flood_geoms, extent_geoms, dates, elevation_items):
    f = OUT / name / f"block{i:02d}.npz"
    if f.exists():
        return json.loads(str(np.load(f)["meta"]))
    if (f.with_suffix("") / "meta.npy").exists():  # already unpacked by ibm_finetune.py
        return json.loads(str(np.load(f.with_suffix("") / "meta.npy")))
    shape = (BLOCK, BLOCK)
    label = np.where(raster(extent_geoms, bounds, shape), raster(flood_geoms, bounds, shape).astype(np.int8), -1).astype(np.int8)
    s1_all, s2_all, meta_dates = [], [], []
    for event_date in dates:  # events with two map dates use whichever dates have a complete radar set
        steps = radar_dates(catalog, bounds, event_date)
        if steps is None:
            continue
        s1 = np.stack([np.stack([mosaic(its, b, bounds, shape, db=True) for b in ("vv", "vh")]) for its in steps], axis=1)
        if np.isnan(s1[:, 2]).mean() > 0.1:  # the event pass must cover the block
            continue
        s2, s2d = [], []
        for k, its in enumerate(steps):
            d, items = s2_day(catalog, bounds, its[0].datetime.date(), 5 if k == 2 else 10)
            if items:
                with ThreadPoolExecutor(6) as pool:
                    s2.append(np.stack(list(pool.map(lambda b: mosaic(items, b, bounds, shape, nodata=0), S2_BANDS))))
            else:
                s2.append(np.full((12, *shape), np.nan, np.float32))
            s2d.append(str(d) if d else None)
        s1_all.append(s1)
        s2_all.append(np.stack(s2, axis=1))
        meta_dates.append({"event": event_date, "radar": [str(its[0].datetime.date()) for its in steps],
                           "orbit": steps[2][0].properties["sat:relative_orbit"], "s2": s2d})
    if not s1_all:
        return None
    dem = mosaic(elevation_items, "data", bounds, shape)
    meta = {"event": name, "block": i, "bounds": list(bounds), "dates": meta_dates,
            "floodPct": round(100 * float((label == 1).sum() / max((label >= 0).sum(), 1)), 2)}
    (OUT / name).mkdir(parents=True, exist_ok=True)
    np.savez(f, label=label, dem=dem.astype(np.float32),
             **{f"s1_{k}": a.astype(np.float16) for k, a in enumerate(s1_all)},
             **{f"s2_{k}": np.nan_to_num(a, nan=0).clip(0, 65535).astype(np.uint16) for k, a in enumerate(s2_all)},
             meta=json.dumps(meta))
    return meta


def main():
    only = sys.argv[1:] or list(EVENTS)
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    rng = random.Random(42)
    index = []
    for name in only:
        gdb, flood_layer, extent_layer, dates, split = EVENTS[name]
        flood_geoms, extent_geoms = shapes(gdb, flood_layer), shapes(gdb, extent_layer)
        blocks = pick_blocks(flood_geoms, extent_geoms, BLOCKS_PER_EVENT, rng)
        print(f"{name} ({split}): {len(blocks)} blocks", flush=True)
        for i, b in enumerate(blocks):
            t0 = time.time()
            dem_items = catalog.search(collections=["cop-dem-glo-30"], bbox=list(b)).item_collection()
            meta = build_block(catalog, name, i, b, flood_geoms, extent_geoms, dates, dem_items)
            if meta is None:
                print(f"  block {i}: skipped (no complete radar set)", flush=True)
                continue
            meta["split"] = split
            index.append(meta)
            print(f"  block {i}: flood {meta['floodPct']}%  radar {[d['radar'] for d in meta['dates']]}  "
                  f"S2 {[d['s2'] for d in meta['dates']]}  ({time.time() - t0:.0f}s)", flush=True)
    idx = OUT / "index.json"
    old = json.loads(idx.read_text()) if idx.exists() else []
    keep = [m for m in old if m["event"] not in only]
    idx.write_text(json.dumps(keep + index, indent=2))


if __name__ == "__main__":
    main()
