"""Combine every measured result into the contract's metrics.json and a readable table.

Only numbers produced by baseline.py, train.py and evaluate.py go in; nothing is typed by hand.
Finished candidates live in results/final/<model>.json (created once per candidate, after all choices were made
on the validation chips).

    python -m floodmodel.compare        (run from lab/pipeline)
"""

import json

from .data import LAB

RESULTS = LAB / "pipeline" / "results"
FINAL = RESULTS / "final"
SOURCES = ["baseline.json", "unet.json"]
NAMES = {
    "threshold-vv": "Fixed threshold (VV)",
    "otsu-vv": "Otsu threshold (VV)",
    "unet-resnet34": "U-Net, ResNet34 (first model)",
}
SETS = {
    "sen1floods11-test": "Test chips (11 countries)",
    "sen1floods11-bolivia": "Bolivia (never seen in training)",
}


def main():
    scores, seen, timing = [], set(), {}
    files = [RESULTS / name for name in SOURCES if (RESULTS / name).exists()]
    if FINAL.exists():
        files += sorted(FINAL.glob("*.json"))
    for path in files:
        data = json.loads(path.read_text())
        if "timing" in data and "model" in data:
            timing[data["model"]] = data["timing"]
        for s in data.get("scores", []):
            key = (s["model"], s["testSet"])
            if key in seen:
                continue
            seen.add(key)
            scores.append(s)

    # strict data-contract format (lab/contract/README.md): every number must lie in [0, 1]
    contract = {"scores": [{k: s[k] for k in ("model", "testSet", "iou", "f1", "precision", "recall")} for s in scores]}
    (RESULTS / "metrics.json").write_text(json.dumps(contract, indent=2))

    lines = ["| Model | Test set | IoU | F1 | Precision | Recall |", "|---|---|---|---|---|---|"]
    for s in sorted(scores, key=lambda s: (s["testSet"], s["iou"])):
        lines.append(
            f"| {NAMES.get(s['model'], s['model'])} | {SETS.get(s['testSet'], s['testSet'])} | "
            f"{s['iou']:.3f} | {s['f1']:.3f} | {s['precision']:.3f} | {s['recall']:.3f} |"
        )
    if timing:
        lines += ["", "## Speed (model alone on the RTX 5070, radar already on disk)", "",
                  "| Model | 3 x 3 km plot (s) | Whole Feni 25 x 39 km (s) |", "|---|---|---|"]
        for m, t in sorted(timing.items()):
            lines.append(f"| {NAMES.get(m, m)} | {t['plot_3x3km']['seconds']:.3f} | {t['feni_25x39km']['seconds']:.3f} |")
    table = "\n".join(lines)
    (RESULTS / "comparison.md").write_text(table + "\n", encoding="utf-8")
    print(table)


if __name__ == "__main__":
    main()
