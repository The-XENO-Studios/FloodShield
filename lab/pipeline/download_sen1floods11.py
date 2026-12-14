"""Download the hand-labelled part of Sen1Floods11 (public Google Cloud bucket, about 1 GB).

What we take:
  S1Hand        Sentinel-1 radar chips (VV, VH), 512 x 512, the model's input
  LabelHand     hand-drawn labels: 1 water, 0 not water, -1 no data
  JRCWaterHand  permanent water from the JRC Global Surface Water map (to tell new flood water from rivers)
  splits        the official train / valid / test / bolivia lists

With --weak it ALSO takes the weakly-labelled part (about 7 GB), used to pre-train before the hand labels:
  S1Weak            4,384 more radar chips from the same flood events (no hand labels)
  S1OtsuLabelWeak   automatic labels made from the radar itself (Otsu threshold)
  S2IndexLabelWeak  automatic labels made from Sentinel-2 optical water indices (not from radar)

Standard library only, so it runs before the pipeline's own environment is ready.
Files that are already complete are skipped, so it is safe to run again.

    python download_sen1floods11.py [--out ../data/sen1floods11] [--weak]
"""

import argparse
import json
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

BUCKET = "sen1floods11"
API = f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o"
FILES = f"https://storage.googleapis.com/{BUCKET}/"
PARTS = {
    "splits": "v1.1/splits/flood_handlabeled/",
    "S1Hand": "v1.1/data/flood_events/HandLabeled/S1Hand/",
    "LabelHand": "v1.1/data/flood_events/HandLabeled/LabelHand/",
    "JRCWaterHand": "v1.1/data/flood_events/HandLabeled/JRCWaterHand/",
}
WEAK_PARTS = {
    "S1OtsuLabelWeak": "v1.1/data/flood_events/WeaklyLabeled/S1OtsuLabelWeak/",
    "S2IndexLabelWeak": "v1.1/data/flood_events/WeaklyLabeled/S2IndexLabelWeak/",
    "S1Weak": "v1.1/data/flood_events/WeaklyLabeled/S1Weak/",
}


def list_objects(prefix):
    """Every object under a prefix, following the API's pages."""
    items, token = [], None
    while True:
        query = {"prefix": prefix, "fields": "items(name,size),nextPageToken", "maxResults": 1000}
        if token:
            query["pageToken"] = token
        url = f"{API}?{urllib.parse.urlencode(query)}"
        for attempt in range(5):  # a slow network can time out a page: try again
            try:
                with urllib.request.urlopen(url, timeout=120) as r:
                    page = json.load(r)
                break
            except Exception:
                if attempt == 4:
                    raise
                time.sleep(5)
        items += page.get("items", [])
        token = page.get("nextPageToken")
        if not token:
            return items


def fetch(name, size, dest):
    if dest.exists() and dest.stat().st_size == size:
        return "skip"
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    url = FILES + urllib.parse.quote(name)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=120) as r, open(part, "wb") as f:
                while chunk := r.read(1 << 20):
                    f.write(chunk)
            if part.stat().st_size != size:
                raise IOError(f"size {part.stat().st_size} != {size}")
            part.replace(dest)
            return "ok"
        except Exception as e:  # network hiccup: try again
            if attempt == 3:
                return f"FAILED {e}"
    return "FAILED"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "data" / "sen1floods11"))
    ap.add_argument("--weak", action="store_true", help="also download the weakly-labelled chips (about 7 GB)")
    args = ap.parse_args()
    out = Path(args.out)

    jobs = []
    for folder, prefix in {**PARTS, **(WEAK_PARTS if args.weak else {})}.items():
        objs = [o for o in list_objects(prefix) if not o["name"].endswith("/")]
        total = sum(int(o["size"]) for o in objs)
        print(f"{folder:13} {len(objs):4} files  {total / 1e6:8.1f} MB", flush=True)
        jobs += [(o["name"], int(o["size"]), out / folder / Path(o["name"]).name) for o in objs]

    done = failed = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(fetch, *job): job for job in jobs}
        for fut in as_completed(futures):
            result = fut.result()
            done += 1
            if result.startswith("FAILED"):
                failed += 1
                print(f"  {futures[fut][0]}: {result}", flush=True)
            if done % 100 == 0 or done == len(jobs):
                print(f"  {done}/{len(jobs)} files", flush=True)
    print("finished" if not failed else f"finished with {failed} failures (run again to retry)")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
