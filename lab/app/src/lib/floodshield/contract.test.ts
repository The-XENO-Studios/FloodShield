import { describe, expect, it } from "vitest";
import { checkRun, type RunUpload } from "./contract";

const good = (): RunUpload => ({
  run: {
    runId: "feni-2024-08",
    aoi: { name: "Feni", bounds: [91.3, 22.9, 91.5, 23.1] },
    dates: ["2024-08-16", "2024-08-28"],
    baseline: { start: "2024-01-01", end: "2024-03-31" },
    method: "unet-resnet34",
    modelVersion: "0.1.0",
    createdAt: "2026-12-07T10:00:00Z",
  },
  metrics: { scores: [{ model: "unet-resnet34", testSet: "sen1floods11-test", iou: 0.7, f1: 0.8, precision: 0.8, recall: 0.8 }] },
  overlays: [{ date: "2024-08-28", file: "2024-08-28.png", bounds: [91.3, 22.9, 91.5, 23.1] }],
  overlayFiles: ["2024-08-28.png"],
  observations: [{ plotId: "rahima", date: "2024-08-28", floodedPct: 85, newWaterPct: 80, meanVvDb: -18, deltaVvDb: -9, qualityFlag: "ok" }],
});
const plots = new Set(["rahima"]);

describe("checkRun", () => {
  it("accepts a complete, valid run", () => {
    expect(checkRun(good(), plots)).toEqual([]);
  });

  it("rejects missing files", () => {
    const run: Partial<RunUpload> = good();
    delete run.metrics;
    expect(checkRun(run, plots)).toContain("metrics.json is missing");
  });

  it("rejects unknown plots, impossible percentages and dates outside the run", () => {
    const run = good();
    run.observations.push({ ...run.observations[0], plotId: "ghost", date: "2024-09-01", newWaterPct: 120 });
    const errors = checkRun(run, plots).join("\n");
    expect(errors).toMatch(/ghost is not a registered plot/);
    expect(errors).toMatch(/not one of run.dates/);
    expect(errors).toMatch(/newWaterPct must be 0–100/);
  });

  it("rejects more new water than water, repeated passes, and a missing overlay picture", () => {
    const run = good();
    run.observations.push({ ...run.observations[0] });
    run.observations[0].newWaterPct = 90;
    run.overlayFiles = [];
    const errors = checkRun(run, plots).join("\n");
    expect(errors).toMatch(/more new water than water/);
    expect(errors).toMatch(/repeats plot rahima/);
    expect(errors).toMatch(/not in overlays/);
  });

  it("accepts crop checks and rejects unknown crop statuses", () => {
    const run = good();
    run.observations[0].cropStatus = "growing";
    expect(checkRun(run, plots)).toEqual([]);
    (run.observations[0] as { cropStatus: string }).cropStatus = "dead";
    expect(checkRun(run, plots).join("\n")).toMatch(/cropStatus must be/);
  });

  it("rejects accuracy numbers outside 0–1 and dates inside the dry baseline", () => {
    const run = good();
    run.metrics.scores[0].iou = 70;
    run.run.dates.push("2024-02-01");
    const errors = checkRun(run, plots).join("\n");
    expect(errors).toMatch(/iou must be between 0 and 1/);
    expect(errors).toMatch(/inside the dry baseline/);
  });
});
