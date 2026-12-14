"""IBM-ESA TerraMind-base-Flood: build the model and run it on one area (runs in .venv-tt).

Source: https://huggingface.co/ibm-esa-geospatial/TerraMind-base-Flood (Apache 2.0), fine-tuned on ImpactMesh-Flood.
The architecture below is copied from the model's own config (terramind_v1_base_impactmesh_flood.yaml).

Inputs (what the model was trained on, from IBM's ImpactMesh data loader):
  S2L2A  12 Sentinel-2 L2A bands (B01..B12 without B10), raw Planetary Computer values
  S1RTC  Sentinel-1 RTC VV, VH in dB
  DEM    Copernicus DEM, metres (one layer, repeated for every date)
  each with 4 dates: a month before, just before the event, the event, after the event.
  No-data becomes 0 BEFORE normalising (as IBM's loader does). Normalised with IBM's flood statistics.
Output: 2 classes; class 1 = flood. Predicted in 256-pixel tiles, stride 208, as IBM's config says.
"""

from pathlib import Path

import numpy as np
import torch

LAB = Path(__file__).resolve().parents[2]
DIR = LAB / "data" / "external" / "terramind-base-flood"
CKPT = DIR / "TerraMind_v1_base_ImpactMesh_flood.pt"

S2_BANDS = ["B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08", "B8A", "B09", "B11", "B12"]
# IBM ImpactMesh data module, datasets_stats["flood"]
MEANS = {
    "S2L2A": [1460.264, 1499.629, 1663.836, 1651.188, 2056.615, 2747.754, 2990.725, 3074.264, 3130.254, 3578.565, 2111.968, 1501.892],
    "S1RTC": [-9.871, -15.993],
    "DEM": [154.914],
}
STDS = {
    "S2L2A": [2587.746, 2477.497, 2315.289, 2303.498, 2283.186, 2087.282, 2048.065, 2099.017, 2008.163, 3010.72, 1332.457, 1162.548],
    "S1RTC": [4.028, 3.899],
    "DEM": [368.796],
}


def build(device="cuda"):
    from terratorch.models import EncoderDecoderFactory

    model = EncoderDecoderFactory().build_model(
        task="segmentation",
        backbone="terramind_v1_base",
        backbone_pretrained=False,  # all weights come from the flood checkpoint below
        backbone_modalities=["S2L2A", "S1RTC", "DEM"],
        backbone_use_temporal=True,
        backbone_temporal_pooling="concat",
        backbone_temporal_n_timestamps=4,
        necks=[{"name": "SelectIndices", "indices": [2, 5, 8, 11]},
               {"name": "ReshapeTokensToImage", "remove_cls_token": False},
               {"name": "LearnedInterpolateToPyramidal"}],
        decoder="UNetDecoder",
        decoder_channels=[512, 256, 128, 64],
        head_dropout=0.1,
        num_classes=2,
    )
    state = torch.load(CKPT, map_location="cpu", weights_only=False)
    state = state.get("state_dict", state)
    state = {k.removeprefix("model."): v for k, v in state.items()}
    missing, unexpected = model.load_state_dict(state, strict=False)
    return model.to(device).eval(), missing, unexpected


def normalise(x: dict) -> dict:
    """x: modality -> (C, T, H, W) float32 with NaN for no data. Returns normalised tensors (no batch dim)."""
    out = {}
    for m, a in x.items():
        a = np.nan_to_num(a, nan=0.0).astype(np.float32)
        mean = np.array(MEANS[m], np.float32)[:, None, None, None]
        std = np.array(STDS[m], np.float32)[:, None, None, None]
        out[m] = torch.from_numpy((a - mean) / std)
    return out


@torch.no_grad()
def flood_probability(model, x: dict, device="cuda", crop=256, stride=208, delta=8, batch=16) -> np.ndarray:
    """Tiled prediction over the whole area: probability of class 1 (flood), (H, W) float32.
    Tiles of 256 overlap; 8 pixels at each tile edge are dropped, as in IBM's tiled inference."""
    xn = normalise(x)
    _, _, H, W = next(iter(xn.values())).shape
    ys = list(range(0, max(H - crop, 0) + 1, stride))
    xs = list(range(0, max(W - crop, 0) + 1, stride))
    if ys[-1] != max(H - crop, 0):
        ys.append(max(H - crop, 0))
    if xs[-1] != max(W - crop, 0):
        xs.append(max(W - crop, 0))
    acc = np.zeros((H, W), np.float32)
    cnt = np.zeros((H, W), np.float32)
    boxes = [(y, x0) for y in ys for x0 in xs]
    for i in range(0, len(boxes), batch):
        chunk = boxes[i:i + batch]
        inp = {m: torch.stack([t[:, :, y:y + crop, x0:x0 + crop] for y, x0 in chunk]).to(device) for m, t in xn.items()}
        with torch.autocast("cuda", dtype=torch.float16):
            logits = model(inp).output
        p = torch.softmax(logits.float(), dim=1)[:, 1].cpu().numpy()
        for (y, x0), pi in zip(chunk, p):
            # drop the outer `delta` pixels of each tile, except at the edges of the whole area
            t, b = (0 if y == 0 else delta), (crop if y + crop >= H else crop - delta)
            l, r = (0 if x0 == 0 else delta), (crop if x0 + crop >= W else crop - delta)
            acc[y + t:y + b, x0 + l:x0 + r] += pi[t:b, l:r]
            cnt[y + t:y + b, x0 + l:x0 + r] += 1
    return acc / np.maximum(cnt, 1)


if __name__ == "__main__":
    m, missing, unexpected = build()
    print("parameters:", sum(p.numel() for p in m.parameters()) / 1e6, "M")
    print("missing keys:", len(missing), missing[:5])
    print("unexpected keys:", len(unexpected), unexpected[:5])
    x = {"S2L2A": np.zeros((12, 4, 512, 512), np.float32), "S1RTC": np.full((2, 4, 512, 512), -12, np.float32),
         "DEM": np.full((1, 4, 512, 512), 10, np.float32)}
    p = flood_probability(m, x)
    print("smoke test output", p.shape, float(p.min()), float(p.max()))
