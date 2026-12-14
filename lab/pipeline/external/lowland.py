"""A "real floods fill the low land and are connected" check on top of IBM's flood map (no training).

Idea (from the project discussion): paddy and other normal wetness is patchy - some low fields wet, some not - while a
flood fills nearly ALL land below its water level around it, as one connected body. For each connected patch of
flagged flood (IBM probability > 0.95, minus GFM normal water; small gaps such as roads bridged by 2 pixels):
  conn-A    keep the patch only if the connected water body (flood + normal water) covers at least A km2
  fill-F    the patch's water level = the 75th percentile of elevation over its pixels; around the patch
            (500 m margin) take all land at or below that level; keep the patch only if at least F of that land is
            wet (flood or normal water). Patches under 0.01 km2 are judged by the same rule.
Variants fixed in advance: conn-0.5, conn-2, fill-0.5, fill-0.7. Chosen on Sylhet June 2024 (validation); the other
Bangladesh events (used to choose nothing so far) are reported as extra evidence. Feni is not touched here.

    .venv-tt\\Scripts\\python.exe -m external.lowland
"""

import json
from collections import defaultdict

import numpy as np
from scipy import ndimage

from .ibm_finetune import DATA, RESULTS, Block, counts, summary

THRESHOLD = 0.95
PIXEL_KM2 = 0.0001  # ~10 m x 10 m
VARIANTS = ["none", "conn-0.5", "conn-2", "fill-0.5", "fill-0.7"]
BRIDGE = ndimage.generate_binary_structure(2, 2)


def keep_mask(flag, normal, dem, variant):
    if variant == "none":
        return flag
    wet = flag | normal
    joined = ndimage.binary_closing(wet, BRIDGE, iterations=2) | wet
    if variant.startswith("conn"):
        area = float(variant.split("-")[1])
        lab, n = ndimage.label(joined, BRIDGE)
        sizes = ndimage.sum_labels(np.ones_like(lab), lab, index=np.arange(1, n + 1)) * PIXEL_KM2
        big = np.zeros(n + 1, bool)
        big[1:] = sizes >= area
        return flag & big[lab]
    need = float(variant.split("-")[1])
    lab, n = ndimage.label(flag | (ndimage.binary_closing(flag, BRIDGE, iterations=2) & joined), BRIDGE)
    keep = np.zeros(n + 1, bool)
    margin = 50  # 500 m
    H, W = flag.shape
    for i, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        ys = slice(max(sl[0].start - margin, 0), min(sl[0].stop + margin, H))
        xs = slice(max(sl[1].start - margin, 0), min(sl[1].stop + margin, W))
        me = lab[ys, xs] == i
        z = dem[ys, xs]
        level = np.nanpercentile(z[me], 75) if np.isfinite(z[me]).any() else np.nan
        if not np.isfinite(level):
            keep[i] = True
            continue
        low = z <= level
        keep[i] = wet[ys, xs][low].mean() >= need if low.any() else True
    return flag & keep[lab]


def main():
    acc = defaultdict(lambda: {v: np.zeros(3, np.int64) for v in VARIANTS})
    for d in sorted(p for p in DATA.glob("*/block*") if p.is_dir()):
        event = d.parent.name
        b = Block(d)
        label = np.asarray(b.label)
        dem = np.load(d / "dem.npy").astype(np.float32)
        preds = {v: np.zeros(label.shape, bool) for v in VARIANTS}
        valid = np.ones(label.shape, bool)
        for k in range(b.n):
            valid &= np.isfinite(np.load(d / f"s1_{k}.npy", mmap_mode="r")[:, 2]).all(0)
            prob = np.load(d / f"ibm_base_prob_{k}.npy").astype(np.float32)
            normal = np.load(d / f"gfm_normal_{k}.npy")[0].astype(bool)
            flag = (prob > THRESHOLD) & ~normal
            for v in VARIANTS:
                preds[v] |= keep_mask(flag, normal, dem, v)
        for v in VARIANTS:
            acc[event][v] += counts(preds[v], label, valid)
        print(f"  {event}/{d.name} done", flush=True)

    out = {e: {v: {k: round(x, 4) for k, x in summary(c).items()} for v, c in a.items()} for e, a in acc.items()}
    val = "sylhet-2024-06"
    for e in [val] + sorted(x for x in out if x != val):
        print(f"\n{e}{'  (VALIDATION)' if e == val else ''}")
        for v in VARIANTS:
            s = out[e][v]
            print(f"   {v:9} IoU {s['iou']:.3f}  P {s['precision']:.3f}  R {s['recall']:.3f}")
    best = max(VARIANTS, key=lambda v: out[val][v]["iou"])
    print(f"\nchosen on validation: {best}")
    (RESULTS / "bgd-lowland.json").write_text(json.dumps({"threshold": THRESHOLD, "scores": out, "chosen": best}, indent=2))


if __name__ == "__main__":
    main()
