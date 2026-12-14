"""Finding and reading Sentinel-1 radar for any area and dates, from Microsoft Planetary Computer.

This is the core of the flood service: given an area (bounds in degrees) and a date range, list the radar
passes, then read VV and VH for just that area, in decibels, on the same ~10 m grid the model was trained on.

Collection: "sentinel-1-rtc" (radiometrically terrain-corrected backscatter, linear power), converted to dB here.

    python -m floodmodel.scenes 91.30 22.90 91.55 23.25 2024-07-15 2024-09-15     (lists passes)
"""

import os
import sys
from dataclasses import dataclass

# Reading cloud-hosted GeoTIFFs quickly: fewer, larger web requests, and no directory listing on open.
for k, v in {
    "GDAL_HTTP_MAX_RETRY": "4",
    "GDAL_HTTP_RETRY_DELAY": "2",
    "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
    "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif,.tiff",
    "GDAL_HTTP_MERGE_CONSECUTIVE_RANGES": "YES",
    "GDAL_HTTP_MULTIPLEX": "YES",
    "GDAL_HTTP_VERSION": "2",
    "VSI_CACHE": "TRUE",
    "GDAL_CACHEMAX": "512",
}.items():
    os.environ.setdefault(k, v)

import numpy as np
import planetary_computer
import pystac_client
import rasterio
from concurrent.futures import ThreadPoolExecutor
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import Window, from_bounds

STAC = "https://planetarycomputer.microsoft.com/api/stac/v1"
COLLECTION = "sentinel-1-rtc"
PIXEL_DEG = 8.983152841195215e-05  # the Sen1Floods11 grid, about 10 m


@dataclass
class Pass:
    id: str
    date: str  # YYYY-MM-DD (UTC)
    time: str  # ISO timestamp
    direction: str  # ascending / descending
    orbit: int  # relative orbit number: the same number means the same viewing geometry
    item: object


def find_passes(bounds, start: str, end: str) -> list[Pass]:
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    items = catalog.search(collections=[COLLECTION], bbox=list(bounds), datetime=f"{start}/{end}").item_collection()
    passes = [
        Pass(
            id=it.id,
            date=it.datetime.strftime("%Y-%m-%d"),
            time=it.datetime.isoformat(),
            direction=it.properties.get("sat:orbit_state", "?"),
            orbit=int(it.properties.get("sat:relative_orbit", -1)),
            item=it,
        )
        for it in items
    ]
    return sorted(passes, key=lambda p: p.time)


def _read_band(href: str, bounds, transform, width, height) -> np.ndarray:
    """One band: read the area's window in the scene's own grid in one go, then reproject it on this computer."""
    with rasterio.open(href) as src:
        native = transform_bounds("EPSG:4326", src.crs, *bounds, densify_pts=21)
        w = from_bounds(*native, transform=src.transform)
        col, row = int(np.floor(w.col_off)) - 2, int(np.floor(w.row_off)) - 2  # a 2-pixel margin for resampling
        win = Window(col, row, int(np.ceil(w.width)) + 4, int(np.ceil(w.height)) + 4).intersection(Window(0, 0, src.width, src.height))
        data = src.read(1, window=win, out_dtype="float32")
        src_transform = src.window_transform(win)
        src_crs, nodata = src.crs, src.nodata
    if nodata is not None:
        data[data == nodata] = np.nan
    out = np.full((height, width), np.nan, np.float32)
    reproject(data, out, src_transform=src_transform, src_crs=src_crs, src_nodata=np.nan,
              dst_transform=transform, dst_crs="EPSG:4326", dst_nodata=np.nan, resampling=Resampling.bilinear)
    with np.errstate(divide="ignore", invalid="ignore"):
        db = 10 * np.log10(out)
    db[~np.isfinite(db)] = np.nan
    return db


def read_area(p: Pass, bounds) -> np.ndarray:
    """VV and VH for the area, (2, H, W) float32 in dB, NaN where the scene has no data."""
    west, south, east, north = bounds
    width = int(round((east - west) / PIXEL_DEG))
    height = int(round((north - south) / PIXEL_DEG))
    transform = rasterio.transform.from_bounds(west, south, east, north, width, height)
    hrefs = [planetary_computer.sign(p.item.assets[name].href) for name in ("vv", "vh")]
    with ThreadPoolExecutor(2) as pool:  # both bands at once
        bands = list(pool.map(lambda h: _read_band(h, bounds, transform, width, height), hrefs))
    return np.stack(bands).astype(np.float32)


def main():
    w, s, e, n = map(float, sys.argv[1:5])
    for p in find_passes((w, s, e, n), sys.argv[5], sys.argv[6]):
        print(f"{p.date}  {p.direction:10}  orbit {p.orbit:3}  {p.id}")


if __name__ == "__main__":
    main()
