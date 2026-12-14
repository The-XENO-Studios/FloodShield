"""Flood-episode monitoring: the "before" image stays fixed while a flood lasts (runs in .venv-tt).

IBM-ESA's TerraMind-base-Flood detects CHANGE between a "before" image and the flood date. With a fixed rule
("before" = about 12 days earlier) a long flood hides itself: in Feni the 2 September pass was compared with 21 August,
already under water, so little "new" flood was left to see. A live system watches every pass, so it can do better:

  For each orbit, passes are processed in time order. The "before" image (anchor) of a pass is the latest
  same-orbit pass at which the area was NOT in a flood. A flood episode starts when the share of the area flagged as
  new flood (IBM probability > THRESHOLD and not GFM normal water for that month) is above S; while it stays above S
  the anchor does not move. When it falls to S or below, that pass becomes the new anchor.
  Other dates: "a month before" = the same-orbit pass nearest anchor - 18 days (anchor itself if none);
  "after" = the next same-orbit pass (the pass itself if none within 36 days).
  A pass's map is final once its next pass has arrived, which matches the payout rule (two passes in a row).

S is chosen from {0.02, 0.05, 0.10} (fixed in advance) on the validation event only (Sylhet June 2024). THRESHOLD is
the 0.95 chosen there earlier. Feni is then run once with the chosen S.

    .venv-tt\\Scripts\\python.exe -m external.episode valid        all three S on the validation blocks
    .venv-tt\\Scripts\\python.exe -m external.episode feni 0.05    the final Feni check
"""

import datetime as dt
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import planetary_computer
import pystac_client

from floodmodel.scenes import COLLECTION, STAC

from .bgd_data import mosaic, s2_day
from .common import CACHE, EXT, KEY, OUT, grid, ours, passes, score, unosat, WINDOWS
from .ibm_finetune import DATA, RESULTS, Block, counts, summary
from .ibm_model import S2_BANDS, build, flood_probability
from .seasonal import normal_water

THRESHOLD = 0.95
S_CHOICES = [0.02, 0.05, 0.10]
STORE = EXT / "episode"


class Area:
    """Radar and Sentinel-2 for one area, read on demand and cached by date."""

    def __init__(self, key, bounds, shape, catalog):
        self.key, self.bounds, self.shape, self.catalog = key, bounds, shape, catalog
        self.dir = STORE / key
        self.dir.mkdir(parents=True, exist_ok=True)
        self.dem = None

    def orbit_dates(self, start, end):
        items = self.catalog.search(collections=[COLLECTION], bbox=list(self.bounds), datetime=f"{start}/{end}").item_collection()
        by = {}
        for it in items:
            by.setdefault(it.properties["sat:relative_orbit"], {}).setdefault(it.datetime.date(), []).append(it)
        return by  # orbit -> date -> items

    def s1(self, date, items):
        f = self.dir / f"s1_{date}.npy"
        if not f.exists():
            np.save(f, np.stack([mosaic(items, b, self.bounds, self.shape, db=True) for b in ("vv", "vh")]).astype(np.float16))
        return np.load(f).astype(np.float32)

    def s2(self, date, days):
        d, items = s2_day(self.catalog, self.bounds, date, days)
        if not items:
            return np.zeros((12, *self.shape), np.float32)
        f = self.dir / f"s2_{d}.npy"
        if not f.exists():
            with ThreadPoolExecutor(6) as pool:
                a = np.stack(list(pool.map(lambda b: mosaic(items, b, self.bounds, self.shape, nodata=0), S2_BANDS)))
            np.save(f, np.nan_to_num(a, nan=0).clip(0, 65535).astype(np.uint16))
        return np.load(f).astype(np.float32)

    def elevation(self):
        if self.dem is None:
            f = self.dir / "dem.npy"
            if not f.exists():
                items = self.catalog.search(collections=["cop-dem-glo-30"], bbox=list(self.bounds)).item_collection()
                np.save(f, mosaic(items, "data", self.bounds, self.shape))
            self.dem = np.load(f)
        return self.dem


def run_orbit(area, model, dates, report, S, normals):
    """Process one orbit's passes in time order; return {date: (flood map, anchor used)} for the report dates."""
    dates = sorted(dates)
    out, anchor = {}, None
    probs = {}
    last = max(report)
    for i, d in enumerate(dates):
        if d > last:  # later passes only matter as an "after" image
            break
        if anchor is None:  # the first pass only becomes the first anchor
            anchor = d
            continue
        pm = min((x for x in dates if -40 <= (x - anchor).days <= -8), key=lambda x: abs((x - anchor).days + 18), default=anchor)
        post = next((x for x in dates[i + 1:] if 4 <= (x - d).days <= 36), d)
        steps = [pm, anchor, d, post]
        key = tuple(steps)
        if key not in probs:
            s1 = np.stack([area.s1(x, dates_items[area.key][x]) for x in steps], axis=1)
            s2 = np.stack([area.s2(x, 5 if k == 2 else 10) for k, x in enumerate(steps)], axis=1)
            dem = area.elevation()
            x_in = {"S2L2A": s2, "S1RTC": s1, "DEM": np.repeat(dem[None, None], 4, axis=1)}
            probs[key] = (flood_probability(model, x_in), np.isfinite(s1[:, 2]).all(0))
        prob, valid = probs[key]
        if d not in normals:
            normals[d] = normal_water(area.bounds, area.shape, d.isoformat())[0]
        flood = (prob > THRESHOLD) & ~normals[d] & valid
        share = flood[valid].mean() if valid.any() else 0.0
        if d in report:
            out[d] = (flood, valid, anchor)
        if share <= S:
            anchor = d  # not in a flood: this pass is the new "before" image
    return out


dates_items = {}  # area key -> date -> items (filled per area)


def area_maps(area, model, report_dates, start, end, S_list):
    """Flood maps for the report dates, for every S."""
    by_orbit = area.orbit_dates(start, end)
    report = {dt.date.fromisoformat(r) for r in report_dates}
    dates_items[area.key] = {d: its for o in by_orbit.values() for d, its in o.items()}
    normals, res = {}, {S: {} for S in S_list}
    for orbit, by_date in by_orbit.items():
        if not report & set(by_date):
            continue
        for S in S_list:
            res[S].update(run_orbit(area, model, list(by_date), report & set(by_date), S, normals))
    return res


def valid_cmd():
    model, missing, unexpected = build()
    assert not missing and not unexpected
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    acc = {S: np.zeros(3, np.int64) for S in S_CHOICES}
    anchors = {}
    for d in sorted(p for p in DATA.glob("sylhet-2024-06/block*") if p.is_dir()):
        t0 = time.time()
        meta = json.loads(str(np.load(d / "meta.npy")))
        label = np.asarray(Block(d).label)
        events = [x["event"] for x in meta["dates"]]
        first = min(dt.date.fromisoformat(e) for e in events)
        area = Area(f"valid-{d.name}", tuple(meta["bounds"]), label.shape, catalog)
        maps = area_maps(area, model, events, (first - dt.timedelta(days=50)).isoformat(),
                         (first + dt.timedelta(days=40)).isoformat(), S_CHOICES)
        for S in S_CHOICES:
            flood, valid = np.zeros(label.shape, bool), np.ones(label.shape, bool)
            for day_, (fl, va, anc) in maps[S].items():
                flood |= fl
                valid &= va
                anchors.setdefault(str(S), {})[f"{d.name} {day_}"] = str(anc)
            acc[S] += counts(flood, label, valid)
        print(f"  {d.name} done ({time.time() - t0:.0f}s)", flush=True)
    out = {str(S): {k: round(v, 4) for k, v in summary(c).items()} for S, c in acc.items()}
    for S in S_CHOICES:
        s = out[str(S)]
        print(f"S = {S:.2f}: IoU {s['iou']:.3f}  P {s['precision']:.3f}  R {s['recall']:.3f}")
    best = max(S_CHOICES, key=lambda S: out[str(S)]["iou"])
    print(f"chosen on validation: S = {best}  (fixed-date rule for comparison: IoU 0.540 at threshold 0.95)")
    (RESULTS / "bgd-episode-valid.json").write_text(json.dumps({"threshold": THRESHOLD, "scores": out, "chosenS": best, "anchors": anchors}, indent=2))


def feni_cmd(S):
    model, missing, unexpected = build()
    assert not missing and not unexpected
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    bounds, shape, _ = grid()
    events = sorted({d for w in WINDOWS.values() for d in ours(w)[2]})
    area = Area(KEY, bounds, shape, catalog)
    maps = area_maps(area, model, events, "2024-06-20", "2024-10-10", [S])[S]
    by_date = {r["date"]: r for r in passes()}
    per_event = [{"event": str(k), "anchor": str(v[2]), "floodPctOfArea": round(100 * v[0].mean(), 2)} for k, v in sorted(maps.items())]
    for p in per_event:
        print(f"{p['event']}: 'before' image {p['anchor']}  flood {p['floodPctOfArea']}% of area")
    results = []
    for layer, window in WINDOWS.items():
        analysed, ref = unosat(layer)
        our_flood, our_valid, used = ours(window)
        ibm = np.zeros(shape, bool)
        for d in used:
            ibm |= maps[dt.date.fromisoformat(d)][0] & np.isfinite(np.load(CACHE / KEY / f"{by_date[d]['pass']}.npy")).all(axis=0)
        common = analysed & our_valid
        r = {"unosatLayer": layer, "window": list(window), "dates": used,
             "ibm-episode": score(ibm, ref, common), "ours-unet-resnet34-newdry": score(our_flood, ref, common)}
        results.append(r)
        i, o = r["ibm-episode"], r["ours-unet-resnet34-newdry"]
        print(f"{window[0]}..{window[1]}  dates {used}\n"
              f"   IBM + GFM normal water + episode rule  IoU {i['iou']:.3f}  P {i['precision']:.3f}  R {i['recall']:.3f}  flood {i['floodPct']}%\n"
              f"   ours                                   IoU {o['iou']:.3f}  P {o['precision']:.3f}  R {o['recall']:.3f}  flood {o['floodPct']}%  (UNOSAT {i['unosatFloodPct']}%)")
    (OUT / "ibm-episode-vs-unosat.json").write_text(json.dumps({
        "event": KEY, "reference": "UNOSAT FL20240825BGD (CC BY-SA), agreement not accuracy",
        "ibm": f"TerraMind-base-Flood as published, threshold {THRESHOLD}, minus GFM monthly normal water, episode rule S={S} (chosen on Sylhet June 2024)",
        "perEvent": per_event, "results": results}, indent=2))


if __name__ == "__main__":
    valid_cmd() if sys.argv[1] == "valid" else feni_cmd(float(sys.argv[2]))
