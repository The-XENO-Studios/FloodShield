// The data contract between the AI pipeline (Python) and the web app.
// Each pipeline run uploads one folder of files; the app checks all of them and rejects the whole run
// if anything is wrong, so bad data can never trigger a payout. lab/contract/README.md has the spec.

import type { IsoDate, Observation } from "./types";

export type Bounds = [west: number, south: number, east: number, north: number];

export interface RunManifest {
  runId: string;
  aoi: { name: string; bounds: Bounds };
  dates: IsoDate[]; // every radar pass in this run
  baseline: { start: IsoDate; end: IsoDate }; // the dry period "new water" is measured against
  method: string; // e.g. "threshold", "unet-resnet34", "prithvi-eo-2"
  modelVersion: string;
  createdAt: string; // ISO timestamp
}

export interface ModelScore {
  model: string;
  testSet: string; // e.g. "sen1floods11-test", "feni-2024-vs-gfm"
  iou: number; // 0–1
  f1: number;
  precision: number;
  recall: number;
}

export interface RunMetrics {
  scores: ModelScore[];
}

export interface Overlay {
  date: IsoDate;
  file: string; // PNG in overlays/
  bounds: Bounds;
}

export interface RunUpload {
  run: RunManifest;
  metrics: RunMetrics;
  overlays: Overlay[];
  observations: Observation[];
  /** File names actually present in overlays/, so a missing picture is caught. */
  overlayFiles: string[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (d: unknown): d is IsoDate => typeof d === "string" && DATE.test(d) && !Number.isNaN(Date.parse(d));
const pct = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;
const unit = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
const num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
const validBounds = (b: unknown): b is Bounds =>
  Array.isArray(b) && b.length === 4 && b.every(num) && b[0] < b[2] && b[1] < b[3] && b[0] >= -180 && b[2] <= 180 && b[1] >= -90 && b[3] <= 90;

/**
 * Checks a whole run. Returns every problem found (not just the first), so the pipeline can be fixed in one go.
 * An empty list means the run can be imported.
 */
export function checkRun(upload: Partial<RunUpload>, knownPlotIds: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const { run, metrics, overlays, observations, overlayFiles } = upload;

  if (!run) errors.push("run.json is missing");
  if (!metrics) errors.push("metrics.json is missing");
  if (!overlays) errors.push("overlays/overlays.json is missing");
  if (!observations) errors.push("observations.json is missing");
  if (!run || !metrics || !overlays || !observations) return errors;

  // run.json
  if (!run.runId || typeof run.runId !== "string") errors.push("run.runId is missing");
  if (!run.aoi?.name || !validBounds(run.aoi?.bounds)) errors.push("run.aoi needs a name and valid bounds [west, south, east, north]");
  if (!run.method) errors.push("run.method is missing");
  if (!run.modelVersion) errors.push("run.modelVersion is missing");
  if (!Array.isArray(run.dates) || run.dates.length === 0) errors.push("run.dates is empty");
  else run.dates.forEach((d) => !isDate(d) && errors.push(`run.dates has a bad date: ${String(d)}`));
  if (!isDate(run.baseline?.start) || !isDate(run.baseline?.end) || run.baseline.start > run.baseline.end)
    errors.push("run.baseline needs a start and end date, start first");
  const runDates = new Set(run.dates ?? []);
  const lastBaseline = run.baseline?.end ?? "";
  for (const d of runDates) if (isDate(d) && d <= lastBaseline) errors.push(`run.dates ${d} is inside the dry baseline`);

  // metrics.json: real numbers only, between 0 and 1
  if (!Array.isArray(metrics.scores) || metrics.scores.length === 0) errors.push("metrics.scores is empty");
  else
    metrics.scores.forEach((s, i) => {
      if (!s.model || !s.testSet) errors.push(`metrics.scores[${i}] needs model and testSet`);
      for (const k of ["iou", "f1", "precision", "recall"] as const)
        if (!unit(s[k])) errors.push(`metrics.scores[${i}].${k} must be between 0 and 1`);
    });

  // overlays
  const files = new Set(overlayFiles ?? []);
  overlays.forEach((o, i) => {
    if (!runDates.has(o.date)) errors.push(`overlays[${i}] date ${o.date} is not one of run.dates`);
    if (!o.file || !files.has(o.file)) errors.push(`overlays[${i}] file ${o.file} is not in overlays/`);
    if (!validBounds(o.bounds)) errors.push(`overlays[${i}] has bad bounds`);
  });

  // observations
  const seen = new Set<string>();
  observations.forEach((o, i) => {
    const at = `observations[${i}]`;
    if (!knownPlotIds.has(o.plotId)) errors.push(`${at} plot ${o.plotId} is not a registered plot`);
    if (!runDates.has(o.date)) errors.push(`${at} date ${o.date} is not one of run.dates`);
    if (!pct(o.floodedPct)) errors.push(`${at}.floodedPct must be 0–100`);
    if (!pct(o.newWaterPct)) errors.push(`${at}.newWaterPct must be 0–100`);
    if (pct(o.floodedPct) && pct(o.newWaterPct) && o.newWaterPct > o.floodedPct + 1e-9)
      errors.push(`${at} has more new water than water`);
    if (!num(o.meanVvDb) || !num(o.deltaVvDb)) errors.push(`${at} radar values must be numbers`);
    if (!["ok", "partial", "bad"].includes(o.qualityFlag)) errors.push(`${at}.qualityFlag must be ok, partial or bad`);
    if (o.cropStatus !== undefined && !["growing", "not_growing", "unclear"].includes(o.cropStatus))
      errors.push(`${at}.cropStatus must be growing, not_growing or unclear`);
    const key = `${o.plotId}@${o.date}`;
    if (seen.has(key)) errors.push(`${at} repeats plot ${o.plotId} on ${o.date}`);
    seen.add(key);
  });

  return errors;
}
