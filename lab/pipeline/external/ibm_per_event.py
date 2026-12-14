"""IBM's model as published, scored against UNOSAT on each Bangladesh event separately (threshold 0.5).

Checks whether UNOSAT's "flood" means the same thing across its products: if IBM agrees well with some events and
badly with others in the same region, the labels disagree with each other, not only with the model.

    .venv-tt\\Scripts\\python.exe -m external.ibm_per_event
"""

import json
from collections import defaultdict

import numpy as np

from .ibm_finetune import DATA, RESULTS, Block, counts, summary
from .ibm_model import build, flood_probability


def main():
    model, missing, unexpected = build()
    assert not missing and not unexpected
    acc = defaultdict(lambda: np.zeros(3, np.int64))
    share = defaultdict(lambda: [0, 0, 0])  # labelled pixels, UNOSAT flood, IBM flood
    for d in sorted(p for p in DATA.glob("*/block*") if p.is_dir()):
        event = d.parent.name
        b = Block(d)
        label = np.asarray(b.label)
        pred, valid = np.zeros(label.shape, bool), np.ones(label.shape, bool)
        for k in range(b.n):
            x = b.inputs(k)
            pred |= flood_probability(model, x) > 0.5
            valid &= np.isfinite(x["S1RTC"][:, 2]).all(0)
        acc[event] += counts(pred, label, valid)
        m = valid & (label >= 0)
        share[event][0] += int(m.sum())
        share[event][1] += int((label[m] == 1).sum())
        share[event][2] += int(pred[m].sum())
    out = {}
    for event in acc:
        s = summary(acc[event])
        n, u, i = share[event]
        out[event] = {**{k: round(v, 3) for k, v in s.items()}, "unosatFloodPct": round(100 * u / n, 1), "ibmFloodPct": round(100 * i / n, 1)}
        print(f"{event:24} IoU {s['iou']:.3f}  P {s['precision']:.3f}  R {s['recall']:.3f}   flood: UNOSAT {out[event]['unosatFloodPct']}%  IBM {out[event]['ibmFloodPct']}%", flush=True)
    (RESULTS / "bgd-per-event-ibm-base.json").write_text(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
