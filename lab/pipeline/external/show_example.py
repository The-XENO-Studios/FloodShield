"""Picture of what IBM's flood model sees for one Feni pass (2 September 2024) and what it outputs.

Row 1: radar (Sentinel-1 VV, dB) for the four time steps: month before | before (episode rule) | flood day | after
Row 2: Sentinel-2 true colour near the same dates (black = no image / no data)
Row 3: elevation | IBM flood probability | old 12-day rule vs episode rule | episode result against UNOSAT

For display only: nothing here is chosen or tuned.

    .venv-tt\\Scripts\\python.exe -m external.show_example
"""

import datetime as dt

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import planetary_computer
import pystac_client
from matplotlib.colors import ListedColormap

from floodmodel.scenes import STAC

from .bgd_data import s2_day
from .common import CACHE, KEY, OUT, grid, unosat, WINDOWS
from .episode import THRESHOLD, Area, dates_items
from .ibm_model import build, flood_probability
from .seasonal import normal_water

DAY = dt.date(2024, 9, 2)
ANCHOR = dt.date(2024, 7, 28)  # what the episode rule chose for this pass (runs/external/ibm-episode-vs-unosat.json)
STEP = 3  # show every 3rd pixel


def main():
    bounds, shape, _ = grid()
    catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)
    area = Area(KEY, bounds, shape, catalog)
    by_orbit = area.orbit_dates("2024-06-20", "2024-10-10")
    dates_items[KEY] = {d: its for o in by_orbit.values() for d, its in o.items()}
    dates = sorted(next(o for o in by_orbit.values() if DAY in o))
    pm = min((x for x in dates if -40 <= (x - ANCHOR).days <= -8), key=lambda x: abs((x - ANCHOR).days + 18), default=ANCHOR)
    post = next((x for x in dates if 4 <= (x - DAY).days <= 36), DAY)
    steps = [pm, ANCHOR, DAY, post]
    names = ["Month before", "Before (last dry pass)", "Flood day", "After"]

    s1 = np.stack([area.s1(x, dates_items[KEY][x]) for x in steps], axis=1)
    s2 = np.stack([area.s2(x, 5 if k == 2 else 10) for k, x in enumerate(steps)], axis=1)
    s2_dates = [s2_day(catalog, bounds, x, 5 if k == 2 else 10)[0] for k, x in enumerate(steps)]
    dem = area.elevation()

    model, missing, unexpected = build()
    assert not missing and not unexpected
    prob = flood_probability(model, {"S2L2A": s2, "S1RTC": s1, "DEM": np.repeat(dem[None, None], 4, axis=1)})
    valid = np.isfinite(s1[:, 2]).all(0)
    normal = normal_water(bounds, shape, DAY.isoformat())[0]
    episode = (prob > THRESHOLD) & ~normal & valid
    old = (np.load(CACHE / KEY / f"ibm-base-prob.{DAY}.npy").astype(np.float32) > THRESHOLD) & ~normal & valid

    layer = next(l for l, w in WINDOWS.items() if w[0] <= DAY.isoformat() <= w[1])
    analysed, ref = unosat(layer)

    s = (slice(None, None, STEP), slice(None, None, STEP))
    fig, ax = plt.subplots(3, 4, figsize=(20, 17))
    for k in range(4):
        ax[0, k].imshow(s1[0, k][s], cmap="gray", vmin=-25, vmax=0)
        ax[0, k].set_title(f"Radar VV: {names[k]}\n{steps[k]}  (dark = smooth water)")
        rgb = np.moveaxis(s2[[3, 2, 1], k], 0, -1)[s] / 3000
        ax[1, k].imshow(rgb.clip(0, 1))
        ax[1, k].set_title(f"Sentinel-2 colour near {steps[k]}\nimage of {s2_dates[k] or 'none found'}")

    im = ax[2, 0].imshow(dem[s], cmap="terrain", vmin=0, vmax=40)
    ax[2, 0].set_title("Elevation (m)")
    fig.colorbar(im, ax=ax[2, 0], fraction=0.04)
    im = ax[2, 1].imshow(np.where(valid, prob, np.nan)[s], cmap="Blues", vmin=0, vmax=1)
    ax[2, 1].set_title(f"IBM flood probability\n(flood if > {THRESHOLD})")
    fig.colorbar(im, ax=ax[2, 1], fraction=0.04)

    # 0 nothing, 1 only old rule, 2 only episode, 3 both, 4 normal water
    cmp_ = np.where(normal, 4, old.astype(int) + 2 * episode.astype(int))
    ax[2, 2].imshow(cmp_[s], cmap=ListedColormap(["white", "orange", "purple", "black", "lightblue"]), vmin=0, vmax=4, interpolation="nearest")
    ax[2, 2].set_title(f"Flood found by: black both, orange only old rule (before 21 Aug)\npurple only episode rule (before {ANCHOR}), light blue = normal water (GFM)")

    # 0 outside UNOSAT, 1 agree no flood, 2 both flood, 3 only ours, 4 only UNOSAT
    v = analysed & valid
    agree = np.where(~v, 0, np.where(episode & ref, 2, np.where(episode, 3, np.where(ref, 4, 1))))
    ax[2, 3].imshow(agree[s], cmap=ListedColormap(["lightgrey", "white", "green", "red", "blue"]), vmin=0, vmax=4, interpolation="nearest")
    ax[2, 3].set_title("Episode result vs UNOSAT (window 28 Aug-4 Sep)\ngreen both flood, red only IBM, blue only UNOSAT")
    for a in ax.flat:
        a.set_xticks([])
        a.set_yticks([])
    fig.suptitle(f"What IBM's model sees for the Feni pass of {DAY}, and what it outputs", fontsize=16)
    fig.tight_layout()
    f = OUT / f"example-{DAY}.png"
    fig.savefig(f, dpi=80)
    print(f)


if __name__ == "__main__":
    main()
