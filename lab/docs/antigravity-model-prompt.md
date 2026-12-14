# Task: make FloodShield's radar flood model as good as it honestly can be

You are continuing work on **FloodShield**, a competition project (Aethermind 2026, Track 2.1 Agriculture) by a
solo student developer in Bangladesh. FloodShield is satellite-checked flood cover that comes with a farm loan:
when Sentinel-1 radar shows a farmer's plot under new flood water long enough, a payout starts by itself.
Your job is the **AI part only**: improve the water-detection model in the lab folder, measure it honestly,
and leave clear notes. Explain what you do in **simple, plain English** (the developer is new to model training).

## 0. Read first

1. `D:\Competition\Aethermind\lab\GUIDE.md`: the whole plan, what is done, results so far, open questions.
2. `D:\Competition\Aethermind\lab\contract\README.md`: the file format the website imports (`metrics.json` etc.).
3. The code in `D:\Competition\Aethermind\lab\pipeline\floodmodel\` (described in section 3).

## 1. Hard rules (do not break these)

- **Work only inside `D:\Competition\Aethermind\lab\`.** Never change, build, commit or push anything in
  `D:\Competition\Aethermind\Website\` (reading it is fine). That is the competition repository; code moves there later, by hand, one
  piece a day. Do not run `git` anywhere.
- **Drive C has under 1 GB free.** Every download, cache, temp file and environment goes on drive D. Before running
  Python, set: `$env:TEMP='D:\tmp'; $env:TMP='D:\tmp'; $env:HF_HOME='D:\tmp\hf-cache'; $env:TORCH_HOME='D:\tmp\torch-cache';
  $env:UV_CACHE_DIR='D:\tmp\uv-cache'; $env:PIP_CACHE_DIR='D:\tmp\pip-cache'`. Check free space on D before any large
  download (`Get-PSDrive D`), and keep at least 15 GB free.
- **Honest numbers only.** Never type a metric by hand, never round up, never report only the best run. Every
  number in a table must come from a results file written by code.
- **No test-set peeking.** Model choices (architecture, settings, epoch, threshold) are made on the **validation**
  split only. The **test** and **Bolivia** splits are evaluated once per finished candidate, at the end, for the
  report. You may NOT pick the final model by its test or Bolivia score. Likewise the Feni/UNOSAT comparison
  (section 5) is a final check, never something to tune against.
- **Never overwrite the current model.** `lab\data\models\unet-resnet34.pt` is the baseline. Save new models with
  new names (e.g. `unet-resnet34-tta.pt`, `terramind-s1-v1.pt`). Only after the decision rule in section 6 says a
  new model wins, write its name into `lab\data\models\CURRENT.txt`.
- **Licences and sources.** For any new dataset or pretrained model, record its source URL and licence in
  `lab\pipeline\SOURCES.md` before using it. Do not use data or weights whose licence forbids this use.
- **Ask before** installing anything outside `lab\pipeline\.venv` (or a second venv you create inside `lab\pipeline\`),
  creating any online account, or spending money.
- Use the developer's GPU sensibly: NVIDIA RTX 5070, 12 GB memory. If something runs out of memory, lower the
  batch size or use gradient accumulation; do not give up on the idea.

## 2. The environment

- Python 3.12 virtual environment: `D:\Competition\Aethermind\lab\pipeline\.venv` (PyTorch 2.11 + CUDA 12.8, works on
  the RTX 5070). Run modules from `lab\pipeline` with `.\.venv\Scripts\python.exe -m floodmodel.<name>`.
- Package installer: `D:\Competition\Aethermind\lab\tools\uv\bin\uv.exe pip install --python .venv\Scripts\python.exe <pkg>`.
  Add anything you install to `lab\pipeline\requirements.txt` with a one-line comment saying why.
- PowerShell 5.1: no `&&`; chain with `;`. Plain `npm` is blocked by the execution policy; use `npm.cmd` if ever needed.

## 3. What exists now

**Data** (`lab\data\sen1floods11\`): the Sen1Floods11 hand-labelled set: 446 chips of 512 × 512 pixels
(about 10 m each), bands VV and VH in dB (NaN = no data), labels 1 water / 0 dry / -1 no data, plus JRC permanent
water per chip, and the official splits: train 252, valid 89, test 90, bolivia 15 (a country never in training).
None of it is from Bangladesh.

**Code** (`lab\pipeline\floodmodel\`):
- `data.py`: loads chips, clips dB values, normalises with mean/std computed from the training chips.
- `metrics.py`: IoU, F1, precision, recall for the water class, over all valid pixels of a split.
- `baseline.py`: fixed VV threshold (chosen on train: -16.75 dB) and Otsu.
- `train.py`: U-Net with ImageNet-pretrained ResNet34 encoder (segmentation-models-pytorch), 2 input channels,
  masked BCE + Dice loss, flips/rotations, AdamW + OneCycle, bf16, best epoch by validation IoU.
- `compare.py`: combines result files into `results\metrics.json` (contract format) and `results\comparison.md`.
- `scenes.py`: finds Sentinel-1 passes for any area/dates on Microsoft Planetary Computer (collection
  `sentinel-1-rtc`, converted to dB) and reads just that area onto the training grid.
- `infer.py`: runs a model over any-size area in overlapping 512 tiles with blended edges.
- `event.py`, `dryseason.py`, `reference.py`: the real Feni August 2024 flood, pass by pass; "new water" per orbit
  track; agreement with UNOSAT's official map (FL20240825BGD). Cached radar is in `lab\data\cache\feni-2024-08\`.

**Results so far** (IoU; see `results\` and GUIDE.md):

| Model | Test | Bolivia |
|---|---|---|
| Otsu | 0.211 | 0.350 |
| Fixed threshold | 0.464 | 0.441 |
| U-Net ResNet34 (current, best epoch 62/80 by validation) | 0.679 | 0.658 |

Feni vs UNOSAT (dry-season normal water, per orbit track): IoU 0.566 / 0.552 for the two UNOSAT windows,
precision about 0.73, recall about 0.70.

## 4. What to try, in this order

Work in small, measured steps. After each step, write its results file and a short note; do not move on with a
broken step.

**Step A: a fair starting point.** Re-run the current U-Net with 3 different seeds (`--seed`) and record the mean and
spread of validation IoU. Every later idea must beat this mean by more than the spread to count as better.
Add `--seed` and an output name to `train.py` if needed (keep its defaults working).

**Step B: cheap wins on the current model** (measure each on validation):
1. **Test-time augmentation:** average predictions over flips/rotations.
2. **Probability threshold:** choose the water threshold on validation instead of fixed 0.5.
3. **Inputs:** add a third channel such as VV−VH (dB difference) or VV/VH ratio; try VH-only vs VV-only as a check.
4. **Training details:** longer training with early stopping, EMA of weights, focal or Lovász loss, random crops
   of 256 with more batches. Change one thing at a time.

**Step C: more training data.** Sen1Floods11 also has a weakly-labelled set on the same public bucket
`gs://sen1floods11` (HTTPS: `https://storage.googleapis.com/sen1floods11/...`):
`v1.1/data/flood_events/WeaklyLabeled/S1Weak/` (4,384 radar chips, about 7 GB) with automatic labels in
`S1OtsuLabelWeak/` (from radar Otsu, 17 MB) and `S2IndexLabelWeak/` (from Sentinel-2 water index, 31 MB).
Extend `download_sen1floods11.py` (it already lists the bucket and resumes) to fetch S1Weak plus both label folders
into `lab\data\sen1floods11\`. Then try: pretrain on weak labels (S2IndexLabelWeak first: those labels do not come
from radar, so the model cannot just learn Otsu) and fine-tune on the 252 hand-labelled training chips. Compare
with Step B's best on validation. Check that no weak chip is the same scene as a valid/test/Bolivia chip (match by
chip ID); drop any overlap and say so.

**Step D: a bigger or newer model.**
1. Stronger encoders in segmentation-models-pytorch (e.g. ResNet50, EfficientNet, ConvNeXt via timm) and
   UNet++ / DeepLabV3+ decoders.
2. **An Earth-observation foundation model.** Prefer one pretrained on **Sentinel-1 radar**, e.g. IBM/ESA
   **TerraMind** through **TerraTorch** (check on Hugging Face which TerraMind checkpoints exist, their licence, and
   that they accept S1 GRD/RTC VV+VH input). Note: **Prithvi-EO-2.0 is trained on optical (HLS) data**, so it is a
   weaker fit for radar-only input; only try it if TerraMind is not usable, and say why. TerraTorch may pin package
   versions: install it in a **separate venv** `lab\pipeline\.venv-tt` (Python 3.12, PyTorch cu128) so the working
   environment is never broken. Fine-tune on the hand-labelled train split, choose on validation.

**Step E: the Bangladesh check.** For the final candidates only, re-run the Feni event and UNOSAT comparison with
the new model (`event.py`, `dryseason.py`, `reference.py ... newdry`). `infer.py` loads one fixed model file; add a
way to choose the model (argument or `CURRENT.txt`) without changing its behaviour for the existing model.
Report the result next to the old one, but do not choose the model by it.

**Optional Step F (only if A–E are done):** one honest domain-shift check: the training chips are Sentinel-1 GRD
processed by Google Earth Engine (σ⁰ dB), while the live service reads Planetary Computer RTC (γ⁰, converted to dB).
Compare the dB distributions of land and water between the two over the same area if you can find an overlap;
if there is a systematic offset, test whether a simple per-band shift improves the Feni agreement, and write it up.

## 5. Things that must keep working

- `results\metrics.json` must stay in the contract format: `{ "scores": [{ "model", "testSet", "iou", "f1",
  "precision", "recall" }] }`, all numbers between 0 and 1. Extend `compare.py` so every finished candidate appears
  in `metrics.json` and `comparison.md` with a clear model name.
- `infer.py` must still run the chosen model on any-size area for the website's live "Run demo" (speed matters:
  note inference time for the 25 × 39 km Feni area and for a 3 × 3 km area for each final candidate; a model that
  is much slower must be clearly better to be worth it).
- Do not change `lab\app\` (the website copy) or the data contract.

## 6. Decision rule for "the new current model"

A candidate replaces `unet-resnet34.pt` only if:
1. its **validation IoU** beats the Step A mean by more than the Step A spread, and
2. it is not clearly worse on precision (false payouts matter more than misses), and
3. its inference time for a 3 × 3 km area stays under about 5 seconds on the RTX 5070.
Then write its name in `lab\data\models\CURRENT.txt` and report its test, Bolivia and Feni numbers, including
where it is worse than the old model.

## 7. Deliverables

1. Code changes in `lab\pipeline\floodmodel\` (readable, commented in plain English, same style as now).
2. `lab\pipeline\results\experiments.md`: one row per experiment: what changed, seed(s), validation IoU (mean and
   spread), training time, and a one-line verdict. Include the ones that failed.
3. Updated `results\metrics.json` and `results\comparison.md` via `compare.py`.
4. `lab\pipeline\SOURCES.md`: every dataset and pretrained model used, with URL and licence.
5. Update `lab\GUIDE.md`: the "Flood model" part of "Done in the lab so far" (new table, which model is current
   and why), and any new open questions. Keep the existing structure and the developer's plain-English tone.
6. A short final summary for the developer: what improved, by how much, what did not work, what you would try
   next, and anything they must decide.

When unsure about a choice that affects the rules above, stop and ask instead of guessing.
