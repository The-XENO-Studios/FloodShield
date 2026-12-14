# External models and checks: what FloodShield's flood map is built from

Every number here is **agreement with UNOSAT's maps** (another organisation's satellite analysis), not accuracy
against the ground. Settings are chosen on the **validation event (Sylhet, June 2024)** only; **Feni (August 2024)
is the final test**, run once per method after its settings were fixed. Results: `runs/external/*.json`.
Downloads and caches: `data/external/` (never copied into the website repo).

## Decision (9 Dec 2026)

- **Main flood map: IBM-ESA TerraMind-base-Flood, as published (unchanged, SHA-256 checked against Hugging Face),
  flood probability > 0.95, minus Copernicus GFM's monthly normal water, with the episode rule for the "before" image.**
- **Backup / second opinion: our U-Net** (`unet-resnet34`, radar only, new water against the dry season), unchanged.
- Rejected after testing (details below): fine-tuning IBM's model on Bangladesh, the U-Net brightness correction,
  the "low land + connected" check, the radar-history check.

## How the main flood map is made

For each Sentinel-1 pass over an area:
1. **Inputs, 4 dates on the same orbit track**: "a month before" (the pass nearest the "before" date minus 18 days),
   **"before"** (episode rule, below), the pass itself, and the next pass ("after"; the pass itself if none within 36
   days). Radar (Sentinel-1 RTC, VV and VH), the least-cloudy Sentinel-2 L2A day near each date, and Copernicus DEM.
2. **IBM's model** gives a flood probability per pixel (tiles of 256 px); flood = probability > 0.95.
3. **Normal water removed**: GFM's reference water mask for that calendar month (1 = permanent, 2 = water normally
   present that month, from Sentinel-1 2017-2021).
4. **Episode rule** ("before" stays fixed while a flood lasts): per orbit, passes are processed in time order. The
   "before" image is the latest pass at which the area was **not** in a flood. A flood episode is running while more
   than S = 10% of the area is flagged; when the share drops to 10% or less, that pass becomes the new "before".
   Why: with a fixed "12 days earlier", a long flood compares against an image that is already flooded and hides itself.
5. A pass's map is final once the next pass has arrived (matches the payout rule: two passes in a row).

Known weaknesses (shown in the Feni test): a slowly starting flood stays under 10% and can become the "before" image
(Feni 18 Aug, 3.9%); fields that became wet between "before" and the pass (Aman paddy planting, July-August) can be
flagged as flood. Monsoon Sentinel-2 images are mostly cloud, so the model relies mainly on radar.

## Final test: Feni, August 2024 (same pixels for every system)

Inside UNOSAT's analysed area where our radar has data. GFM's excluded pixels count as "no flood" (a plot there could
never be paid from GFM's map). IoU / precision / recall.

| System | 18–26 Aug | 28 Aug–4 Sep |
|---|---|---|
| **IBM + GFM normal water + episode rule (main)** | **0.620** / 0.756 / 0.775 | **0.655** / 0.664 / 0.979 |
| IBM + GFM normal water, fixed "12 days before" | 0.674 / 0.779 / 0.833 | 0.490 / 0.718 / 0.606 |
| IBM alone, fixed "12 days before", threshold 0.5 | 0.669 / 0.744 / 0.870 | 0.507 / 0.682 / 0.664 |
| Our U-Net, dry-season normal water (backup) | 0.566 / 0.736 / 0.710 | 0.552 / 0.724 / 0.698 |
| Our U-Net + brightness shift + GFM mask (rejected) | 0.481 / 0.614 / 0.690 | 0.566 / 0.655 / 0.805 |
| Copernicus GFM, published flood extent | 0.296 / 0.994 / 0.296 | 0.625 / 0.973 / 0.637 |
| *(not admissible)* IBM, first run | *0.695 / 0.738 / 0.923* | *0.640 / 0.650 / 0.976* |

The first IBM run picked its "before" date by hand using when the Feni flood began, so it cannot be reported as a
result. Averaged over both windows: main 0.638, fixed-date IBM + GFM 0.582, U-Net 0.559.
Main-model passes and the "before" image the episode rule chose: 18 Aug ← 6 Aug (3.9% flagged), 21 Aug ← 28 Jul
(22.7%), 28 Aug ← 11 Jul (22.9%), 30 Aug ← 18 Aug (6.3%), 2 Sep ← 28 Jul (16.8%).
Picture of the inputs and outputs for 2 Sep: `runs/external/example-2024-09-02.png` (`show_example.py`).

## Validation: Sylhet, June 2024 (8 blocks of 10 × 10 km, UNOSAT TC20240502BGD)

| Method | IoU | Precision | Recall |
|---|---|---|---|
| IBM alone, threshold 0.5 | 0.462 | 0.477 | 0.935 |
| **IBM + GFM normal water, threshold 0.95** (threshold chosen here from 0.30–0.95) | **0.540** | 0.584 | 0.878 |
| + episode rule, S = 0.02 / 0.05 / **0.10** | 0.531 / 0.530 / **0.537** | 0.584 (S 0.10) | 0.868 (S 0.10) |
| + radar-history check (already dark on ≥2 / ≥1 passes 6–21 days before) | 0.554 / 0.423 | 0.604 / 0.566 | 0.870 / 0.626 |
| + low land + connected, best variant (fill-0.5) | 0.543 | 0.594 | 0.862 |
| U-Net, original | 0.344 | 0.370 | 0.834 |
| U-Net + GFM normal water | 0.496 | 0.570 | 0.793 |
| U-Net + brightness shift (land medians) + GFM (chosen U-Net variant) | 0.497 | 0.544 | 0.851 |

Why the rejected checks were rejected:
- **Radar-history check**: +0.014 with N ≥ 2, but one pass less (N ≥ 1) removes a quarter of the real flood: too
  fragile. Sylhet in June is natural haor filling, so it did not test paddy at all.
- **Low land + connected** ("a flood fills all low land around it and is one connected body"): +0.003 on validation
  (noise) and lower IoU on all 5 other Bangladesh events (−0.015 to −0.20). It raises precision a little but removes
  more real flood than false alarms. Results per event: `bgd-lowland.json`.
- **U-Net brightness shift**: Planetary Computer radar is brighter than the Sen1Floods11 radar the U-Net learned on
  (`results/domainshift.json`, train chips). Subtracting the land medians (VV 1.28, VH 1.57 dB) added only +0.001 on
  validation and made Feni window 1 clearly worse (0.481 vs 0.566). On Sylhet the U-Net was not missing water (recall
  0.83); its real problem was seasonal water, which the GFM mask fixes there.
- **Fine-tuning IBM's model** on 5 Bangladesh events (40 blocks): validation IoU about 0.37 after 2 epochs with the
  backbone frozen, worse than the published model (0.462); a full fine-tune does not fit in 12 GB of GPU memory.

**Lesson:** one validation event is a weak basis for choosing. Sylhet's false alarms are seasonal haor water; Feni's
are paddy and a long river flood. Before any further choice, add **Chattogram 2021** (Aman season, nothing chosen
on it yet) as a second validation event.

## IBM's model on each Bangladesh event (published model, threshold 0.5, `bgd-per-event-ibm-base.json`)

| Event | IoU | Precision | Recall | Flood share UNOSAT / IBM |
|---|---|---|---|---|
| Sylhet 25 May 2022 | 0.669 | 0.886 | 0.732 | 37.8% / 31.3% |
| Sylhet 28 May 2022 | 0.698 | 0.904 | 0.754 | 44.8% / 37.3% |
| Rangpur 21 Jun 2022 | 0.495 | 0.588 | 0.758 | 14.3% / 18.4% |
| Chattogram 29 Jul 2021 | 0.358 | 0.450 | 0.635 | 4.3% / 6.0% |
| Chattogram 8 Aug 2021 | 0.370 | 0.733 | 0.428 | 6.4% / 3.7% |
| Sylhet 19–22 Jun 2024 (validation) | 0.462 | 0.477 | 0.935 | 20.1% / 39.3% |

The same Sylhet haors are flagged in May 2022 and June 2024 alike, but UNOSAT calls them flood only in May 2022 (early
flash flood) and not in late June 2024 (normally full): the reason for the GFM monthly normal-water step.
In Chattogram 2021 (paddy season, small floods) IBM's problem is mostly **missing** flood, not false alarms.

## Scripts (run from `lab/pipeline`; `.venv-tt` unless noted)

| Script | What |
|---|---|
| `common.py` | The Feni grid, UNOSAT on that grid, our U-Net's maps, one scoring routine |
| `gfm.py` | Copernicus GFM flood maps for Feni, scored (main `.venv`) |
| `ibm_model.py` | IBM-ESA TerraMind-base-Flood: build, load weights, normalise, tiled prediction |
| `ibm_feni.py` | IBM on Feni with the fixed date rule (`--threshold`) |
| `ibm_classcheck.py` | Checks that IBM's class 1 means flood (new water), not all water |
| `bgd_data.py` | Builds the 48 Bangladesh blocks (UNOSAT labels, radar, Sentinel-2, DEM) |
| `ibm_finetune.py` | Block loader and scoring helpers; the abandoned fine-tuning |
| `ibm_per_event.py` | IBM per Bangladesh event |
| `seasonal.py` | GFM monthly normal water; threshold choice on validation; Feni check |
| `episode.py` | **The episode rule**: S chosen on validation, Feni check |
| `show_example.py` | The picture of one pass's inputs and outputs |
| `history_check.py` | Radar-history check (rejected) |
| `lowland.py` | Low land + connected check (rejected) |
| `unet_fix.py` | U-Net brightness shift and GFM mask: validation and Feni (rejected) |

## Sources and licences (also listed in `pipeline/SOURCES.md`)

| What | Where from | Licence | Used for |
|---|---|---|---|
| **TerraMind-base-Flood** (IBM / ESA, fine-tuned on ImpactMesh-Flood) | https://huggingface.co/ibm-esa-geospatial/TerraMind-base-Flood | Apache 2.0 | **Main flood model** |
| **ImpactMesh** data loader code (normalisation statistics copied into `ibm_model.py`) | https://github.com/IBM/ImpactMesh | see repo; dataset CC BY 4.0 | Feeding the model its inputs the way it was trained |
| **Copernicus EMS Global Flood Monitoring (GFM)**: `ensemble_flood_extent`, `exclusion_mask`, `reference_water_mask` | EODC STAC https://stac.eodc.eu/api/v1, collection `GFM`; files on https://data.eodc.eu | Free and open Copernicus EMS data; terms: https://global-flood.emergency.copernicus.eu/terms-of-service/ . Credit: Copernicus Emergency Management Service, © European Union | Monthly normal water (main map); comparison |
| **Sentinel-2 L2A** | Microsoft Planetary Computer, `sentinel-2-l2a` | Copernicus Sentinel data terms (free and open) | Input to IBM's model |
| **Copernicus DEM GLO-30** | Microsoft Planetary Computer, `cop-dem-glo-30` | Copernicus DEM licence (free; © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA) | Input to IBM's model; low-land check |
| **UNOSAT flood maps, Bangladesh**: FL20240825BGD (Feni), TC20240502BGD (Sylhet 2024), FL20220525BGD (Sylhet / Rangpur 2022), FL20210729BGD (Chattogram 2021) | https://unosat.org/products/ and HDX | CC BY-SA (as stated with the products) | Reference maps: validation, final test, the abandoned fine-tuning |

Checked: the Feni 2024 flood is **not** in ImpactMesh-Flood's train/val/test lists (the only samples in the region
are 13 from EMSR661, tile 46QDH, none in the Feni area), so IBM's model never saw this flood.
