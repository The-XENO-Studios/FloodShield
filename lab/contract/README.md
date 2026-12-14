# Data contract: AI pipeline → web app

Each pipeline run produces one folder and uploads it to the app's import endpoint. The app checks
**everything** (`app/src/lib/floodshield/contract.ts`, function `checkRun`) and rejects the whole run if
anything is wrong, so bad data can never trigger a payout.

```
runs/<runId>/
  run.json            what was processed and how
  metrics.json        measured model accuracy (real numbers only)
  observations.json   one row per plot per radar pass
  overlays/
    overlays.json     one entry per date: picture file and map bounds
    <date>.png        flood picture for that date (transparent where dry)
  samples/            optional example predictions for the model page
```

## run.json

| Field | Type | Notes |
|---|---|---|
| `runId` | string | e.g. `feni-2024-08` |
| `aoi` | `{ name, bounds }` | bounds are `[west, south, east, north]` in degrees |
| `dates` | `YYYY-MM-DD[]` | every radar pass in the run; all after the baseline |
| `baseline` | `{ start, end }` | the dry period "new water" is measured against |
| `method` | string | `threshold`, `unet-resnet34`, `prithvi-eo-2`, … |
| `modelVersion` | string | |
| `createdAt` | ISO timestamp | |

## metrics.json

`{ "scores": [{ "model", "testSet", "iou", "f1", "precision", "recall" }] }`. All four numbers are between 0 and 1.
`testSet` names what was measured, e.g. `sen1floods11-test` or `feni-2024-vs-gfm` (our map compared with the
Copernicus Global Flood Monitoring map).

## observations.json

An array of:

| Field | Type | Notes |
|---|---|---|
| `plotId` | string | must be a registered plot |
| `date` | `YYYY-MM-DD` | must be one of `run.dates` |
| `floodedPct` | 0–100 | all water on the plot |
| `newWaterPct` | 0–100 | water not there in the baseline; never more than `floodedPct` |
| `meanVvDb` | number | mean VV backscatter on the plot, dB |
| `deltaVvDb` | number | change from the baseline, dB (flooding is negative) |
| `qualityFlag` | `ok` \| `partial` \| `bad` | `bad` passes are skipped by the rules engine |
| `cropStatus` | `growing` \| `not_growing` \| `unclear` (optional) | from the crop check; used to activate cover and for stage 2 |

One row per plot per date; a repeat is rejected.

## overlays/overlays.json

An array of `{ "date", "file", "bounds" }`. Each `file` must exist in `overlays/`, and each `date` must be one of `run.dates`.
