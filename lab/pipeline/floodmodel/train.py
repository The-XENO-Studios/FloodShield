"""Train a water-finding network on Sentinel-1 radar chips (default: U-Net, ResNet34 encoder pretrained on ImageNet).

- Inputs: VV and VH (optionally VV-VH), clipped and scaled with statistics computed from the training chips.
- Pixels with no label or no radar are ignored by the loss and by every score.
- The best epoch is chosen on the VALIDATION chips. Test and Bolivia chips are NOT looked at here at all:
  they are scored once per finished candidate, at the end, by `python -m floodmodel.evaluate --final`.
- Every run writes results/experiments/<name>.json (settings, best epoch, validation scores, time) and a
  per-epoch log, and saves data/models/<name>.pt. An existing model file is never overwritten.

    python -m floodmodel.train --name a-base-s1 --seed 1 --epochs 80        (run from lab/pipeline)

Options, each changing ONE thing compared with the first model (see results/experiments.md):
    --inputs vv,vh,diff     extra input channel (VV-VH in dB); or vv / vh alone as a check
    --loss focal-dice | lovasz | bce-lovasz     instead of BCE + Dice
    --ema 0.99              keep a smoothed (moving average) copy of the weights and use that one
    --crop 256              train on random 256 x 256 crops (4 per chip per epoch, so 4 x as many batches)
    --patience 40           stop early when validation has not improved for this many epochs
    --decoder / --encoder   a different network (e.g. unetplusplus, resnet50, tu-convnext_tiny), or
                            --decoder terramind --encoder terramind_v1_base (needs the .venv-tt environment)
    --data weak-s2          train on the weakly-labelled chips (Step C pre-training)
    --init <model name>     start from the weights of an earlier model file (Step C fine-tuning)
"""

import os

# caches on drive D (drive C is nearly full); must be set before huggingface_hub / torch are imported
os.environ.setdefault("HF_HOME", r"D:\tmp\hf-cache")
os.environ.setdefault("TORCH_HOME", r"D:\tmp\torch-cache")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import argparse
import copy
import csv
import json
import random
import time

import numpy as np
import torch
import torch.nn.functional as F

from .data import LAB, band_stats, load_split, normalise
from .metrics import score
from .models import MODELS, TERRAMIND_S1GRD_STATS, build, predict

OUT = LAB / "pipeline" / "results"
EXPERIMENTS = OUT / "experiments"


def seed_all(seed: int):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)  # also seeds the GPU


# ---------------------------------------------------------------- losses (all ignore pixels without a label)

def dice_loss(logits, target, valid):
    p = torch.sigmoid(logits) * valid
    return 1 - (2 * (p * target).sum() + 1) / (p.sum() + (target * valid).sum() + 1)


def bce(logits, target, valid):
    return (F.binary_cross_entropy_with_logits(logits, target, reduction="none") * valid).sum() / valid.sum().clamp(min=1)


def focal(logits, target, valid, gamma=2.0):
    """Like BCE, but easy pixels (already right with high confidence) count less, so hard edges count more."""
    ce = F.binary_cross_entropy_with_logits(logits, target, reduction="none")
    p_true = torch.exp(-ce)
    return (((1 - p_true) ** gamma) * ce * valid).sum() / valid.sum().clamp(min=1)


def lovasz(logits, target, valid):
    """Lovasz hinge: a loss that directly pushes up IoU (Berman et al. 2018), over all labelled pixels of the batch."""
    keep = valid.flatten() > 0
    lg, t = logits.flatten()[keep], target.flatten()[keep]
    if t.numel() == 0:
        return logits.sum() * 0
    signs = 2 * t - 1
    errors = 1 - lg * signs
    errors_sorted, order = torch.sort(errors, descending=True)
    gt = t[order]
    gts = gt.sum()
    inter = gts - gt.cumsum(0)
    union = gts + (1 - gt).cumsum(0)
    jaccard = 1 - inter / union
    jaccard[1:] = jaccard[1:] - jaccard[:-1]
    return torch.dot(F.relu(errors_sorted), jaccard)


LOSSES = {
    "bce-dice": lambda l, t, v: bce(l, t, v) + dice_loss(l, t, v),  # the first model's loss
    "focal-dice": lambda l, t, v: focal(l, t, v) + dice_loss(l, t, v),
    "lovasz": lovasz,
    "bce-lovasz": lambda l, t, v: bce(l, t, v) + lovasz(l, t, v),
}


def masked_loss(logits, target, kind="bce-dice"):
    valid = (target >= 0).float()
    return LOSSES[kind](logits, target.clamp(min=0).float(), valid)


# ---------------------------------------------------------------- augmentation (on the GPU, one chip at a time)

def augment(x, y, crop=0):
    """Random flips and quarter turns (water looks the same from any direction), and optionally a random crop."""
    if crop:
        h, w = x.shape[-2:]
        top, left = random.randint(0, h - crop), random.randint(0, w - crop)
        x, y = x[..., top : top + crop, left : left + crop], y[..., top : top + crop, left : left + crop]
    if random.random() < 0.5:
        x, y = x.flip(-1), y.flip(-1)
    if random.random() < 0.5:
        x, y = x.flip(-2), y.flip(-2)
    k = random.randint(0, 3)
    return x.rot90(k, (-2, -1)), y.rot90(k, (-2, -1))


# ---------------------------------------------------------------- training data

class HandChips:
    """The 252 hand-labelled training chips, kept on the GPU (about 0.5 GB).
    Input scaling comes from these chips, unless fixed `stats` are given (TerraMind uses its own)."""

    def __init__(self, inputs, device, stats=None):
        _, raw, y = load_split("train")
        self.stats = stats or band_stats(raw, y, inputs)
        self.x = torch.from_numpy(normalise(raw, self.stats, inputs)).to(device)
        self.y = torch.from_numpy(y.astype(np.int8))[:, None].to(device)

    def __len__(self):
        return len(self.x)

    def get(self, idx):
        return self.x[idx], self.y[idx]


class WeakChips:
    """The weakly-labelled chips (Step C), read from the memory-mapped files made by `floodmodel.weak`."""

    def __init__(self, labels, inputs, stats, device):
        from .weak import open_weak

        self.radar, self.label = open_weak(labels)
        self.inputs, self.stats, self.device = inputs, stats, device

    def __len__(self):
        return len(self.radar)

    def get(self, idx):
        idx = np.sort(idx.cpu().numpy())
        x = normalise(np.asarray(self.radar[idx], dtype=np.float32), self.stats, self.inputs)
        y = np.asarray(self.label[idx])[:, None]
        return torch.from_numpy(x).to(self.device), torch.from_numpy(y).to(self.device)


# ---------------------------------------------------------------- the training loop

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="unet-resnet34", help="model file and results name")
    ap.add_argument("--group", default=None, help="experiment group, e.g. the same settings with different seeds")
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--accum", type=int, default=1, help="add up gradients over this many batches (if memory is short)")
    ap.add_argument("--lr", type=float, default=5e-4)
    ap.add_argument("--backbone-lr-scale", type=float, default=1.0, help="slower learning rate on the pretrained encoder, e.g. 0.1")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--decoder", default="unet")
    ap.add_argument("--encoder", default="resnet34")
    ap.add_argument("--inputs", default="vv,vh")
    ap.add_argument("--loss", default="bce-dice", choices=sorted(LOSSES))
    ap.add_argument("--ema", type=float, default=0.0, help="moving-average decay for the weights, e.g. 0.99 (0 = off)")
    ap.add_argument("--crop", type=int, default=0, help="train on random crops of this size (0 = full 512 chips)")
    ap.add_argument("--patience", type=int, default=0, help="stop after this many epochs without improvement (0 = never)")
    ap.add_argument("--data", default="hand", choices=["hand", "weak-s2", "weak-otsu"])
    ap.add_argument("--init", default=None, help="start from this earlier model file's weights")
    ap.add_argument("--overwrite", action="store_true", help="allow replacing an existing model file")
    args = ap.parse_args()

    model_file = MODELS / f"{args.name}.pt"
    if model_file.exists() and not args.overwrite:
        raise SystemExit(f"{model_file} already exists; choose another --name (models are never overwritten by accident)")
    seed_all(args.seed)
    device = torch.device("cuda")
    inputs = args.inputs.split(",")

    hand = HandChips(inputs, device, TERRAMIND_S1GRD_STATS if args.decoder == "terramind" else None)
    stats = hand.stats  # from the hand-labelled training chips (or TerraMind's own), the same for every chip this model sees
    print("input stats from training chips (mean, std):", [tuple(round(v, 2) for v in s) for s in stats], flush=True)
    train = hand if args.data == "hand" else WeakChips(args.data.split("-")[1], inputs, stats, device)
    print(f"training on {args.data}: {len(train)} chips", flush=True)
    _, valid_raw, valid_y = load_split("valid")
    valid_x = torch.from_numpy(normalise(valid_raw, stats, inputs))

    model = build(args.decoder, args.encoder, len(inputs), pretrained=args.init is None).to(device)
    if args.init:
        init = torch.load(MODELS / f"{args.init}.pt", map_location=device, weights_only=False)
        model.load_state_dict(init["state"])
        print(f"started from the weights of {args.init}", flush=True)
    ema = copy.deepcopy(model).eval() if args.ema else None

    # with crops, every chip is visited (512 / crop)^2 times per epoch, so an epoch still sees as many pixels,
    # but in more, smaller batches
    repeats = (512 // args.crop) ** 2 if args.crop else 1
    steps_per_epoch = (len(train) * repeats + args.batch - 1) // args.batch
    if args.backbone_lr_scale != 1.0:
        enc = model.net.encoder if hasattr(model, "net") else model.encoder
        enc_ids = {id(p) for p in enc.parameters()}
        enc_p = [p for p in model.parameters() if id(p) in enc_ids]
        dec_p = [p for p in model.parameters() if id(p) not in enc_ids]
        opt = torch.optim.AdamW([{"params": enc_p, "lr": args.lr * args.backbone_lr_scale}, {"params": dec_p, "lr": args.lr}], weight_decay=1e-4)
        max_lr = [args.lr * args.backbone_lr_scale, args.lr]
    else:
        opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
        max_lr = args.lr
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=max_lr, total_steps=max(1, args.epochs * steps_per_epoch // args.accum), pct_start=0.1)

    MODELS.mkdir(parents=True, exist_ok=True)
    EXPERIMENTS.mkdir(parents=True, exist_ok=True)
    best, log = (-1.0, -1, None), []
    start = time.time()
    for epoch in range(1, args.epochs + 1):
        model.train()
        order = torch.randperm(len(train) * repeats) % len(train)
        losses = []
        for step, i in enumerate(range(0, len(order), args.batch)):
            xs, ys = train.get(order[i : i + args.batch])
            pairs = [augment(xs[j], ys[j], args.crop) for j in range(len(xs))]
            xb = torch.stack([p[0] for p in pairs])
            yb = torch.stack([p[1] for p in pairs])
            with torch.autocast("cuda", dtype=torch.bfloat16):
                logits = model(xb)
            loss = masked_loss(logits.float(), yb, args.loss)
            (loss / args.accum).backward()
            if (step + 1) % args.accum == 0:
                opt.step()
                opt.zero_grad(set_to_none=True)
                if sched.last_epoch < sched.total_steps - 1:
                    sched.step()
                if ema is not None:  # smoothed copy: ema = decay * ema + (1 - decay) * current
                    with torch.no_grad():
                        for pe, p in zip(ema.parameters(), model.parameters()):
                            pe.lerp_(p, 1 - args.ema)
                        for be, b in zip(ema.buffers(), model.buffers()):
                            be.copy_(b)
            losses.append(loss.item())

        judged = ema if ema is not None else model
        v = score(predict(judged, valid_x, device) > 0.5, valid_y)
        log.append({"epoch": epoch, "loss": float(np.mean(losses)), **{f"valid_{k}": v[k] for k in ("iou", "f1", "precision", "recall")}})
        mark = ""
        if v["iou"] > best[0]:
            best = (v["iou"], epoch, v)
            torch.save({"state": judged.state_dict(), "stats": stats, "inputs": inputs, "epoch": epoch, "name": args.name,
                        "arch": {"decoder": args.decoder, "encoder": args.encoder}, "threshold": 0.5, "tta": False,
                        "seed": args.seed, "args": vars(args)}, model_file)
            mark = "  * best so far"
        print(f"epoch {epoch:3}  loss {np.mean(losses):.4f}  valid IoU {v['iou']:.3f}  F1 {v['f1']:.3f}  ({time.time() - start:.0f}s){mark}", flush=True)
        if args.patience and epoch - best[1] >= args.patience:
            print(f"no improvement for {args.patience} epochs: stopping early", flush=True)
            break

    with open(EXPERIMENTS / f"{args.name}-log.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(log[0]))
        w.writeheader()
        w.writerows(log)
    record = {
        "name": args.name, "group": args.group or args.name, "seed": args.seed, "settings": vars(args),
        "best_epoch": best[1], "epochs_run": len(log), "seconds": round(time.time() - start),
        "valid": {k: best[2][k] for k in ("iou", "f1", "precision", "recall")},
    }
    (EXPERIMENTS / f"{args.name}.json").write_text(json.dumps(record, indent=2))
    print(f"best epoch {best[1]}: valid IoU {best[0]:.4f}  ({record['seconds']}s)", flush=True)


if __name__ == "__main__":
    main()
