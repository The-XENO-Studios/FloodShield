"""Adapt IBM-ESA TerraMind-base-Flood to Bangladesh, choosing everything on a held-out event (runs in .venv-tt).

Data: external/bgd_data.py blocks (UNOSAT flood maps as labels). Train = 2021/2022 events, validation = Sylhet June
2024. Feni August 2024 is never used here; it is the final check only (external/ibm_feni.py).

    python -m external.ibm_finetune unpack                after bgd_data.py: blocks -> memory-mappable files
    python -m external.ibm_finetune eval-base             IBM's model as it is: validation scores over thresholds
    python -m external.ibm_finetune train --name bgd-ft1  light fine-tune; keeps the epoch with the best validation IoU

Fine-tuning settings are deliberately gentle (small learning rate, few epochs), because there are only a few dozen
10 x 10 km blocks and the labels are another model's output.
"""

import argparse
import io
import json
import os
import random
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from .ibm_model import MEANS, STDS, build, flood_probability

LAB = Path(__file__).resolve().parents[2]
DATA = LAB / "data" / "external" / "bgd-flood"
MODELS = LAB / "data" / "models"
RESULTS = LAB / "pipeline" / "runs" / "external"
THRESHOLDS = [round(t, 2) for t in np.arange(0.3, 0.96, 0.05)]


def unpack():
    """Each finished block.npz -> a folder of .npy files that can be read from disk piece by piece (memory-mapped),
    so training never holds all blocks in memory. The .npz is removed once its folder is written."""
    for f in sorted(DATA.glob("*/block*.npz")):
        d = f.with_suffix("")
        d.mkdir(exist_ok=True)
        z = np.load(f)
        for k in z.files:
            np.save(d / f"{k}.npy", z[k])
        z.close()
        f.unlink()


def blocks(split):
    out = []
    for d in sorted(p for p in DATA.glob("*/block*") if p.is_dir()):
        meta = json.loads(str(np.load(d / "meta.npy")))
        is_valid = meta["event"].startswith("sylhet-2024")
        if (split == "valid") == is_valid:
            out.append(d)
    return out


class Block:
    """One block's arrays, memory-mapped from disk."""

    def __init__(self, d):
        self.label = np.load(d / "label.npy", mmap_mode="r")
        self.dem = np.load(d / "dem.npy", mmap_mode="r")
        self.s1 = [np.load(f, mmap_mode="r") for f in sorted(d.glob("s1_*.npy"))]
        self.s2 = [np.load(f, mmap_mode="r") for f in sorted(d.glob("s2_*.npy"))]
        self.n = len(self.s1)

    def inputs(self, k, y=0, x=0, h=None, w=None):
        """Model inputs for date k (optionally a window): modality -> (C, 4, h, w) float32 (NaN = no data).
        Sentinel-2 0 = no data, exactly what IBM's loader feeds."""
        h = h or self.label.shape[0]
        w = w or self.label.shape[1]
        sl = (slice(y, y + h), slice(x, x + w))
        dem = np.asarray(self.dem[sl], np.float32)
        return {"S2L2A": np.asarray(self.s2[k][(...,) + sl], np.float32),
                "S1RTC": np.asarray(self.s1[k][(...,) + sl], np.float32),
                "DEM": np.repeat(dem[None, None], 4, axis=1)}


def counts(pred, label, valid):
    m = valid & (label >= 0)
    p, t = pred[m], label[m] == 1
    return np.array([(p & t).sum(), (p & ~t).sum(), (~p & t).sum()], np.int64)


def summary(c):
    tp, fp, fn = map(float, c)
    return {"iou": tp / max(tp + fp + fn, 1), "precision": tp / max(tp + fp, 1), "recall": tp / max(tp + fn, 1),
            "f1": 2 * tp / max(2 * tp + fp + fn, 1)}


@torch.no_grad()
def evaluate(model, files):
    """Validation counts for every threshold, over all blocks. A block's flood = union over its dates."""
    model.eval()
    acc = {t: np.zeros(3, np.int64) for t in THRESHOLDS}
    for d in files:
        b = Block(d)
        label = np.asarray(b.label)
        probs, valid = [], np.ones(label.shape, bool)
        for k in range(b.n):
            x = b.inputs(k)
            probs.append(flood_probability(model, x))
            valid &= np.isfinite(x["S1RTC"][:, 2]).all(0)
        for t in THRESHOLDS:
            acc[t] += counts(np.any([p > t for p in probs], axis=0), label, valid)
    return {t: summary(c) for t, c in acc.items()}


def normalise_t(x):
    out = {}
    for m, a in x.items():
        a = torch.nan_to_num(a, nan=0.0)
        mean = torch.tensor(MEANS[m], device=a.device)[None, :, None, None, None]
        std = torch.tensor(STDS[m], device=a.device)[None, :, None, None, None]
        out[m] = (a - mean) / std
    return out


def sample(data, crop, rng):
    b = rng.choice(data)
    H, W = b.label.shape
    y, x = rng.randrange(0, H - crop + 1), rng.randrange(0, W - crop + 1)
    k = rng.randrange(b.n)
    xi = b.inputs(k, y, x, crop, crop)
    lab = np.asarray(b.label[y:y + crop, x:x + crop])
    # D4 augmentation: water looks the same from any direction
    r, flip = rng.randrange(4), rng.random() < 0.5
    def aug(a):
        a = np.rot90(a, r, axes=(-2, -1))
        return np.ascontiguousarray(a[..., ::-1] if flip else a)
    return {m: aug(a) for m, a in xi.items()}, aug(lab)


def save_safely(obj, out, tries=5):
    """Serialise in memory, write to a temporary file, then rename: a model file is either complete or absent.
    (On Windows, torch.save straight to disk sometimes fails mid-write when another program touches the file.)"""
    buf = io.BytesIO()
    torch.save(obj, buf)
    data = buf.getvalue()
    tmp = out.with_suffix(".tmp")
    for i in range(tries):
        try:
            tmp.write_bytes(data)
            os.replace(tmp, out)
            return
        except OSError as e:
            print(f"  save failed ({e}), retrying", flush=True)
            time.sleep(2 * (i + 1))
    raise RuntimeError(f"could not save {out}")


def train(args):
    torch.manual_seed(args.seed)
    rng = random.Random(args.seed)
    train_files, valid_files = blocks("train"), blocks("valid")
    print(f"train blocks {len(train_files)}, validation blocks {len(valid_files)}", flush=True)
    data = [Block(d) for d in train_files]

    model, missing, unexpected = build()
    assert not missing and not unexpected
    backbone = [p for n, p in model.named_parameters() if n.startswith("encoder")]
    rest = [p for n, p in model.named_parameters() if not n.startswith("encoder")]
    groups = [{"params": rest, "lr": args.lr}]
    if args.backbone_lr_scale > 0:
        groups.append({"params": backbone, "lr": args.lr * args.backbone_lr_scale})
    else:
        # frozen backbone: only the neck, decoder and head learn. Needs far less GPU memory (training the whole
        # 168 M-parameter model on 4 dates does not fit in 12 GB), and suits a few dozen labelled blocks.
        for p in backbone:
            p.requires_grad_(False)
    print(f"trainable parameters: {sum(p.numel() for g in groups for p in g['params']) / 1e6:.1f} M "
          f"of {sum(p.numel() for p in model.parameters()) / 1e6:.1f} M", flush=True)
    opt = torch.optim.AdamW(groups, weight_decay=0.01)
    scaler = torch.amp.GradScaler()
    log, best = [], (-1, None)
    out = MODELS / f"ibm-terramind-flood-{args.name}.pt"
    for epoch in range(1, args.epochs + 1):
        model.train()
        t0, losses = time.time(), []
        for _ in range(args.steps):
            opt.zero_grad(set_to_none=True)
            # gradients are added up over `accum` small batches (same training, less GPU memory)
            for _ in range(args.accum):
                batch = [sample(data, args.crop, rng) for _ in range(args.batch)]
                x = {m: torch.from_numpy(np.stack([b[0][m] for b in batch])).float().cuda() for m in batch[0][0]}
                y = torch.from_numpy(np.stack([b[1] for b in batch])).long().cuda()
                with torch.autocast("cuda", dtype=torch.float16):
                    logits = model(normalise_t(x)).output
                logits = logits.float()
                ce = F.cross_entropy(logits, y, ignore_index=-1)
                valid = (y >= 0).float()
                p1 = torch.softmax(logits, 1)[:, 1] * valid
                t1 = (y == 1).float() * valid
                dice = 1 - (2 * (p1 * t1).sum() + 1) / (p1.sum() + t1.sum() + 1)
                loss = ce + dice
                scaler.scale(loss / args.accum).backward()
                losses.append(loss.item())
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(opt)
            scaler.update()
        scores = evaluate(model, valid_files)
        at05 = scores[0.5]
        best_t = max(scores, key=lambda t: scores[t]["iou"])
        row = {"epoch": epoch, "loss": float(np.mean(losses)), "valid_at_0.5": at05, "best_threshold": best_t,
               "valid_at_best": scores[best_t], "seconds": round(time.time() - t0)}
        log.append(row)
        flag = ""
        if at05["iou"] > best[0]:
            best = (at05["iou"], epoch)
            save_safely({"state_dict": model.state_dict(), "settings": vars(args), "epoch": epoch}, out)
            flag = "  * best so far (saved)"
        print(f"epoch {epoch:2}  loss {row['loss']:.3f}  valid IoU@0.5 {at05['iou']:.3f}  P {at05['precision']:.3f}  "
              f"R {at05['recall']:.3f}  | best thr {best_t}: IoU {scores[best_t]['iou']:.3f}  ({row['seconds']}s){flag}", flush=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / f"bgd-finetune-{args.name}.json").write_text(json.dumps(
        {"name": args.name, "settings": vars(args), "best_epoch": best[1], "best_valid_iou_at_0.5": best[0], "log": log}, indent=2))


def eval_base():
    model, missing, unexpected = build()
    assert not missing and not unexpected
    scores = evaluate(model, blocks("valid"))
    for t, s in scores.items():
        print(f"threshold {t:.2f}: IoU {s['iou']:.3f}  P {s['precision']:.3f}  R {s['recall']:.3f}", flush=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "bgd-valid-ibm-base.json").write_text(json.dumps(
        {"model": "ibm-esa-geospatial/TerraMind-base-Flood as published", "split": "valid (Sylhet June 2024)",
         "scores": {str(t): s for t, s in scores.items()}}, indent=2))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["unpack", "eval-base", "train"])
    ap.add_argument("--name", default="bgd-ft1")
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--steps", type=int, default=150, help="batches per epoch")
    ap.add_argument("--batch", type=int, default=2)
    ap.add_argument("--accum", type=int, default=2, help="batches whose gradients are added up per step (batch x accum = 4)")
    ap.add_argument("--crop", type=int, default=256)
    ap.add_argument("--lr", type=float, default=5e-5)
    ap.add_argument("--backbone-lr-scale", type=float, default=0.0, help="0 = backbone frozen (default)")
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()
    {"unpack": unpack, "eval-base": eval_base, "train": lambda: train(args)}[args.cmd]()


if __name__ == "__main__":
    main()
