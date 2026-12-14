"""Running the trained model on an area of any size, and turning the result into pictures and numbers.

Which model: `load_model()` reads data/models/CURRENT.txt (one model name); without that file it uses the
first model, unet-resnet34.pt, exactly as before. `load_model("unet-resnet34-tta")` picks one by name.
Each model file carries its own settings (input channels, water threshold, TTA); see models.py.
"""

import os

os.environ.setdefault("HF_HOME", r"D:\tmp\hf-cache")
os.environ.setdefault("TORCH_HOME", r"D:\tmp\torch-cache")

import numpy as np
import torch
from PIL import Image

from .data import DEFAULT_INPUTS, LAB, normalise
from .models import load, probabilities, resolve

MODEL_FILE = LAB / "data" / "models" / "unet-resnet34.pt"  # the first model (kept for older callers)


def load_model(name_or_path=None, device="cuda"):
    """(model, settings). settings has "stats", "inputs", "threshold", "tta" and "name"."""
    return load(resolve(name_or_path), device)


def threshold_of(settings) -> float:
    """The water threshold that goes with a model (0.5 for the first model)."""
    return settings.get("threshold", 0.5) if isinstance(settings, dict) else 0.5


@torch.no_grad()
def water_probability(model, settings, radar: np.ndarray, tile=512, overlap=64, device="cuda") -> np.ndarray:
    """Water probability (H, W) for a radar area (2, H, W) in dB of any size.

    The area is cut into overlapping 512 x 512 tiles (the size the model learned on); where tiles overlap,
    their answers are averaged with weights that fade towards the tile edges, so no seams show.
    `settings` is what load_model returns (older code may pass just the list of band stats).
    """
    if isinstance(settings, dict):
        stats, inputs, tta = settings["stats"], settings["inputs"], settings["tta"]
    else:
        stats, inputs, tta = settings, DEFAULT_INPUTS, False
    x = normalise(radar, stats, inputs)
    _, h, w = x.shape
    ph, pw = max(h, tile), max(w, tile)
    x = np.pad(x, ((0, 0), (0, ph - h), (0, pw - w)))
    step = tile - overlap
    ramp = np.minimum(np.arange(tile) + 1, np.arange(tile)[::-1] + 1).astype(np.float32)
    weight = np.minimum.outer(np.minimum(ramp, overlap), np.minimum(ramp, overlap))
    out = np.zeros((ph, pw), np.float32)
    norm = np.zeros((ph, pw), np.float32)
    ys = list(range(0, ph - tile + 1, step)) + ([ph - tile] if (ph - tile) % step else [])
    xs = list(range(0, pw - tile + 1, step)) + ([pw - tile] if (pw - tile) % step else [])
    for y0 in ys:
        batch, spots = [], []
        for x0 in xs:
            batch.append(x[:, y0 : y0 + tile, x0 : x0 + tile])
            spots.append(x0)
        xb = torch.from_numpy(np.stack(batch)).to(device)
        p = probabilities(model, xb, tta).cpu().numpy()
        for prob, x0 in zip(p, spots):
            out[y0 : y0 + tile, x0 : x0 + tile] += prob * weight
            norm[y0 : y0 + tile, x0 : x0 + tile] += weight
    prob = (out / np.maximum(norm, 1e-6))[:h, :w]
    prob[~np.isfinite(radar).all(axis=0)] = np.nan
    return prob


def overlay_png(water: np.ndarray, path, rgba=(43, 64, 232, 210), max_side=1600):
    """Blue where there is water, transparent elsewhere, for laying over a map."""
    img = np.zeros(water.shape + (4,), np.uint8)
    img[water] = rgba
    im = Image.fromarray(img, "RGBA")
    if max(im.size) > max_side:
        s = max_side / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.NEAREST)
    im.save(path, optimize=True)
