"""What does IBM's class 1 mean: flood only, or any water (rivers and ponds too)?

On each pass, "normal water" = water our model sees that it ALSO saw in the dry season (water & ~newdry).
If IBM's class 1 meant "any water", it would mark nearly all of that; if "flood only", little of it.

    python -m external.ibm_classcheck
"""

import numpy as np

from .common import CACHE, KEY, passes


def main():
    for r in passes():
        f = CACHE / KEY / f"ibm-terramind-flood.{r['date']}.npy"
        if not f.exists():
            continue
        ibm = np.load(f)
        water = np.load(CACHE / KEY / f"{r['pass']}.water.npy")
        newdry = np.load(CACHE / KEY / f"{r['pass']}.newdry.npy")
        normal = water & ~newdry
        new = newdry
        dry_land = ~water
        print(f"{r['date']} orbit {r['orbit']:3}: IBM 'flood' on normal water {100 * ibm[normal].mean():5.1f}%  "
              f"on new water {100 * ibm[new].mean():5.1f}%  on land we call dry {100 * ibm[dry_land].mean():5.1f}%  "
              f"(normal water = {100 * normal.mean():.1f}% of area)")


if __name__ == "__main__":
    main()
