"""Building, saving and loading the water models, so training, evaluation and the flood service all agree.

A model file (.pt) holds:
  state      the learned weights (or "members": several sets of weights, for an ensemble that averages them)
  arch       which network: {"decoder": "unet", "encoder": "resnet34"}
  stats      mean and std of each input channel, from the training chips
  inputs     which input channels, e.g. ["vv", "vh"] or ["vv", "vh", "diff"]
  threshold  water probability above which a pixel counts as water (0.5 unless chosen on validation)
  tta        True = average the answers over the 8 flips/turns of each tile (test-time augmentation)

The first model (unet-resnet34.pt) was saved before this file existed; it loads with the old defaults
(U-Net ResNet34, VV + VH, threshold 0.5, no TTA), so it behaves exactly as before.
"""

import os

os.environ.setdefault("HF_HOME", r"D:\tmp\hf-cache")
os.environ.setdefault("TORCH_HOME", r"D:\tmp\torch-cache")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import numpy as np
import segmentation_models_pytorch as smp
import torch
from torch import nn

from .data import DEFAULT_INPUTS, LAB

MODELS = LAB / "data" / "models"
DECODERS = {"unet": smp.Unet, "unetplusplus": smp.UnetPlusPlus, "deeplabv3plus": smp.DeepLabV3Plus}

# TerraMind's own input scaling for Sentinel-1 GRD in dB (from IBM's TerraMind Sen1Floods11 config): the
# foundation model was pretrained on inputs scaled this way, so we feed it the same.
TERRAMIND_S1GRD_STATS = [(-12.599, 5.195), (-20.293, 5.890)]


class TerraMindSeg(nn.Module):
    """TerraMind (an Earth-observation foundation model, pretrained on Sentinel-1 radar among other data) with a
    U-Net-style decoder, built by TerraTorch. Only available in the .venv-tt environment.
    Returns one water logit per pixel, like the other models."""

    def __init__(self, backbone="terramind_v1_base", pretrained=True):
        super().__init__()
        from terratorch.models import EncoderDecoderFactory

        layers = [2, 5, 8, 11] if "large" not in backbone else [5, 11, 17, 23]
        self.net = EncoderDecoderFactory().build_model(
            task="segmentation", backbone=backbone, backbone_pretrained=pretrained, backbone_modalities=["S1GRD"],
            necks=[{"name": "SelectIndices", "indices": layers}, {"name": "ReshapeTokensToImage", "remove_cls_token": False},
                   {"name": "LearnedInterpolateToPyramidal"}],
            decoder="UNetDecoder", decoder_channels=[512, 256, 128, 64], head_dropout=0.1, num_classes=2,
        )

    def forward(self, x):
        out = self.net({"S1GRD": x}).output  # two classes: dry, water
        return (out[:, 1] - out[:, 0])[:, None]  # softmax over 2 classes = sigmoid of this difference


def build(decoder="unet", encoder="resnet34", in_channels=2, pretrained=True) -> nn.Module:
    """A segmentation network with one output (water). `pretrained` starts the encoder from pretrained weights
    (ImageNet for the usual encoders; TerraMind's own for decoder="terramind")."""
    if decoder == "terramind":
        return TerraMindSeg(encoder, pretrained)
    return DECODERS[decoder](encoder, encoder_weights="imagenet" if pretrained else None, in_channels=in_channels, classes=1)


class Ensemble(nn.Module):
    """Several models of the same kind; the answer is the average of their water probabilities."""

    def __init__(self, members):
        super().__init__()
        self.members = nn.ModuleList(members)

    def forward(self, x):
        p = torch.stack([torch.sigmoid(m(x).float()) for m in self.members]).mean(0)
        return torch.logit(p.clamp(1e-6, 1 - 1e-6))  # back to a logit, so callers can treat it like one model


def settings_of(ckpt: dict) -> dict:
    """How to use a model file: inputs, stats, threshold, TTA (old files get the old defaults)."""
    arch = ckpt.get("arch")
    if not isinstance(arch, dict):  # "unet-resnet34" in the first model file
        arch = {"decoder": "unet", "encoder": "resnet34"}
    return {
        "arch": arch,
        "inputs": list(ckpt.get("inputs", DEFAULT_INPUTS)),
        "stats": ckpt["stats"],
        "threshold": float(ckpt.get("threshold", 0.5)),
        "tta": bool(ckpt.get("tta", False)),
        "name": ckpt.get("name", "unet-resnet34"),
    }


def load(path, device="cuda"):
    """(model ready for prediction, settings dict) from a model file."""
    ckpt = torch.load(path, map_location=device, weights_only=False)
    s = settings_of(ckpt)
    a = s["arch"]
    states = ckpt["members"] if "members" in ckpt else [ckpt["state"]]
    members = []
    for state in states:
        m = build(a["decoder"], a["encoder"], len(s["inputs"]), pretrained=False)
        m.load_state_dict(state)
        members.append(m)
    model = members[0] if len(members) == 1 else Ensemble(members)
    return model.to(device).eval(), s


def resolve(name_or_path=None):
    """A model file from a name ("unet-resnet34-tta"), a path, or (if nothing is given) data/models/CURRENT.txt.
    With no CURRENT.txt, the first model (unet-resnet34.pt) is used, as before."""
    if name_or_path is None:
        current = MODELS / "CURRENT.txt"
        name_or_path = current.read_text().strip() if current.exists() else "unet-resnet34"
    p = MODELS / f"{name_or_path}.pt" if not str(name_or_path).endswith(".pt") else name_or_path
    return p


def _views(xb):
    """The 8 ways to flip/turn a square tile (water looks the same from any direction)."""
    for flip in (False, True):
        x = xb.flip(-1) if flip else xb
        for k in range(4):
            yield flip, k, x.rot90(k, (-2, -1))


def _undo(p, flip, k):
    p = p.rot90(-k, (-2, -1))
    return p.flip(-1) if flip else p


@torch.no_grad()
def probabilities(model, xb: torch.Tensor, tta=False) -> torch.Tensor:
    """Water probability (N, H, W) for a batch of normalised tiles (N, C, H, W) already on the GPU.
    With tta=True, the 8 flipped/turned versions are each predicted, turned back, and averaged."""
    with torch.autocast("cuda", dtype=torch.bfloat16):
        if not tta or xb.shape[-1] != xb.shape[-2]:
            return torch.sigmoid(model(xb).float())[:, 0]
        total = None
        for flip, k, x in _views(xb):
            p = _undo(torch.sigmoid(model(x).float())[:, 0], flip, k)
            total = p if total is None else total + p
        return total / 8


@torch.no_grad()
def predict(model, x_norm, device="cuda", tta=False, batch=8) -> np.ndarray:
    """Water probability (N, H, W) for normalised chips (N, C, H, W), given as numpy or a tensor."""
    model.eval()
    out = []
    for i in range(0, len(x_norm), batch):
        xb = x_norm[i : i + batch]
        xb = (torch.from_numpy(xb) if isinstance(xb, np.ndarray) else xb).to(device)
        out.append(probabilities(model, xb, tta).cpu().numpy())
    return np.concatenate(out)
