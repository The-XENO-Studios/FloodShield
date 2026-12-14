"""Our U-Net (unet-resnet34) with two cheap fixes, chosen on the validation event (Sylhet June 2024) only.

1. Brightness correction. The U-Net learned on Sen1Floods11 radar (Google Earth Engine GRD); the live service reads
   Planetary Computer RTC, which is brighter (pipeline/results/domainshift.json, measured on TRAIN chips only):
     land  VV +1.28 dB, VH +1.57 dB      water VV +1.56 dB, VH +2.83 dB   (medians, RTC minus GRD)
   One fixed shift per band is subtracted from every radar image before the U-Net sees it. Variants, fixed in
   advance: none | land medians | water medians.
2. GFM normal water. New water (flood-day water minus water seen in February-March on the same orbit) also minus
   Copernicus GFM's monthly reference water (1 = permanent, 2 = seasonal), as for IBM's model (external/seasonal.py).

    .venv-tt\\Scripts\\python.exe -m external.unet_fix valid           all variants on the Sylhet 2024 blocks
    .venv-tt\\Scripts\\python.exe -m external.unet_fix feni land 1     final Feni check with the chosen variant
"""

import json
import sys
import time

import numpy as np
import planetary_computer
import pystac_client

from floodmodel.infer import load_model, threshold_of, water_probability
from floodmodel.scenes import COLLECTION, STAC, find_passes

from .bgd_data import mosaic
from .common import CACHE, EXT, KEY, OUT, grid, passes, score, unosat, WINDOWS
from .ibm_finetune import DATA, RESULTS, Block, counts, summary
from .seasonal import normal_water

_shift = json.loads((OUT.parents[1] / "results" / "domainshift.json").read_text())["summary"]
SHIFTS = {
    "none": (0.0, 0.0),
    "land": (_shift["land-VV"]["median_dB"], _shift["land-VH"]["median_dB"]),
    "water": (_shift["water-VV"]["median_dB"], _shift["water-VH"]["median_dB"]),
}
DRY = ("2024-02-01", "2024-03-31")
STORE = EXT / "unet-valid"


def corrected(radar, shift):
    return radar - np.array(SHIFTS[shift], np.float32)[:, None, None]


def water(model, settings, radar, shift):
    p = water_probability(model, settings, corrected(radar, shift))
    return np.nan_to_num(p, nan=0) > threshold_of(settings)


def dry_radar(catalog, name, bounds, shape, orbit):
    """The first two February-March passes on this orbit (as floodmodel/dryseason.py), cached per block."""
    d = STORE / name
    d.mkdir(parents=True, exist_ok=True)
    items = catalog.search(collections=[COLLECTION], bbox=list(bounds), datetime=f"{DRY[0]}/{DRY[1]}").item_collection()
    by_day = {}
    for it in items:
        if it.properties["sat:relative_orbit"] == orbit:
            by_day.setdefault(it.datetime.date(), []).append(it)
    out = []
    for day in sorted(by_day)[:2]:
        f = d / f"dry_{orbit}_{day}.npy"
        if not f.exists():
            t0 = time.time()
            a = np.stack([mosaic(by_day[day], b, bounds, shape, db=True) for b in ("vv", "vh")])
            np.save(f, a.astype(np.float16))
            print(f"    dry pass {day} orbit {orbit} downloaded ({time.time() - t0:.0f}s)", flush=True)
        out.append(np.load(f).astype(np.float32))
    return out


def valid_cmd():
    model, settings = load_model("unet-resnet34")
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    variants = [(s, g) for s in SHIFTS for g in (0, 1)]
    acc = {v: np.zeros(3, np.int64) for v in variants}
    for d in sorted(p for p in DATA.glob("sylhet-2024-06/block*") if p.is_dir()):
        meta = json.loads(str(np.load(d / "meta.npy")))
        b = Block(d)
        label = np.asarray(b.label)
        preds = {v: np.zeros(label.shape, bool) for v in variants}
        valid = np.ones(label.shape, bool)
        for k in range(b.n):
            event = np.load(d / f"s1_{k}.npy")[:, 2].astype(np.float32)
            valid &= np.isfinite(event).all(0)
            dry = dry_radar(catalog, d.name, meta["bounds"], label.shape, meta["dates"][k]["orbit"])
            gfm = np.load(d / f"gfm_normal_{k}.npy")[0].astype(bool)
            for s in SHIFTS:
                normal = np.zeros(label.shape, bool)
                for r in dry:
                    normal |= water(model, settings, r, s)
                new = water(model, settings, event, s) & ~normal
                preds[(s, 0)] |= new
                preds[(s, 1)] |= new & ~gfm
        for v in variants:
            acc[v] += counts(preds[v], label, valid)
        print(f"  {d.name} done", flush=True)
    out = {f"{s}{'+gfm' if g else ''}": {k: round(x, 4) for k, x in summary(c).items()} for (s, g), c in acc.items()}
    for name, sc in out.items():
        print(f"{name:12} IoU {sc['iou']:.3f}  P {sc['precision']:.3f}  R {sc['recall']:.3f}")
    best = max(out, key=lambda n: out[n]["iou"])
    print(f"chosen on validation: {best}   (IBM + GFM normal water, thr 0.95: IoU 0.540; episode rule: 0.537)")
    (RESULTS / "unet-fix-valid.json").write_text(json.dumps({"model": "unet-resnet34", "shifts": SHIFTS, "scores": out, "chosen": best}, indent=2))


def feni_cmd(shift, use_gfm):
    """Final Feni check: same U-Net 'new water against the dry season', with the chosen shift and GFM mask."""
    model, settings = load_model("unet-resnet34")
    bounds, shape, _ = grid()
    rows = passes()
    orbits = {r["orbit"] for r in rows}
    dry = {}
    picked = {}
    for p in find_passes(bounds, *DRY):  # the same dry passes floodmodel/dryseason.py used (already cached)
        if p.orbit in orbits and len(picked.setdefault(p.orbit, [])) < 2:
            picked[p.orbit].append(p)
    for orbit, ps in picked.items():
        dry[orbit] = np.zeros(shape, bool)
        for p in ps:
            dry[orbit] |= water(model, settings, np.load(CACHE / KEY / f"{p.id}.npy"), shift)
    results = []
    for layer, window in WINDOWS.items():
        analysed, ref = unosat(layer)
        flood, valid, used = np.zeros(shape, bool), np.ones(shape, bool), []
        for r in rows:
            if window[0] <= r["date"] <= window[1] and (CACHE / KEY / f"{r['pass']}.newdry.npy").exists():
                radar = np.load(CACHE / KEY / f"{r['pass']}.npy")
                ok = np.isfinite(radar).all(0)
                new = water(model, settings, radar, shift) & ~dry[r["orbit"]] & ok
                if use_gfm:
                    new &= ~normal_water(bounds, shape, r["date"])[0]
                flood |= new
                valid &= ok
                used.append(r["date"])
        base = np.zeros(shape, bool)
        for r in rows:
            if r["date"] in used:
                base |= np.load(CACHE / KEY / f"{r['pass']}.newdry.npy") & np.isfinite(np.load(CACHE / KEY / f"{r['pass']}.npy")).all(0)
        common = analysed & valid
        res = {"unosatLayer": layer, "window": list(window), "dates": used,
               "unet-fixed": score(flood, ref, common), "unet-original": score(base, ref, common)}
        results.append(res)
        f, o = res["unet-fixed"], res["unet-original"]
        print(f"{window[0]}..{window[1]}  dates {used}\n"
              f"   U-Net fixed ({shift}{' + GFM' if use_gfm else ''})  IoU {f['iou']:.3f}  P {f['precision']:.3f}  R {f['recall']:.3f}  flood {f['floodPct']}%\n"
              f"   U-Net original          IoU {o['iou']:.3f}  P {o['precision']:.3f}  R {o['recall']:.3f}  flood {o['floodPct']}%  (UNOSAT {f['unosatFloodPct']}%)")
    (OUT / "unet-fixed-vs-unosat.json").write_text(json.dumps({
        "event": KEY, "reference": "UNOSAT FL20240825BGD (CC BY-SA), agreement not accuracy",
        "unet": f"unet-resnet34, shift {shift} {SHIFTS[shift]} dB subtracted, GFM normal water {'removed' if use_gfm else 'not used'} (chosen on Sylhet June 2024)",
        "results": results}, indent=2))


if __name__ == "__main__":
    if sys.argv[1] == "valid":
        valid_cmd()
    else:
        feni_cmd(sys.argv[2], bool(int(sys.argv[3])))
