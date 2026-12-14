// The website's demo plots as real records, so the engine can be checked against what the site shows.
// DEMO DATA: these people, plots and amounts are examples, not real farmers.
// Pass dates are 6 days apart for simplicity; the real Feni 2024 passes were 2 to 7 days apart (see GUIDE.md).

import type { CropStatus, Loan, Observation, Policy } from "./types";

type DemoPlot = "rahima" | "karim" | "seven" | "empty";
const season = { seasonStart: "2026-07-01", seasonEnd: "2026-11-30" };

export const demoPolicies: Record<DemoPlot, Pick<Policy, "plotId" | "sumInsured" | "seasonStart" | "seasonEnd" | "status">> = {
  rahima: { plotId: "rahima", sumInsured: 20000, ...season, status: "active" },
  karim: { plotId: "karim", sumInsured: 15000, ...season, status: "active" },
  seven: { plotId: "seven", sumInsured: 12500, ...season, status: "active" },
  // took the loan, but no crop was ever seen on the plot
  empty: { plotId: "empty", sumInsured: 15000, ...season, status: "waiting_for_crop" },
};

export const demoLoans: Record<DemoPlot, Pick<Loan, "installment" | "outstanding">> = {
  rahima: { installment: 4000, outstanding: 40000 },
  karim: { installment: 3000, outstanding: 30000 },
  seven: { installment: 2500, outstanding: 25000 },
  empty: { installment: 3000, outstanding: 30000 },
};

const pass = (plotId: string, date: string, newWaterPct: number, cropStatus?: CropStatus): Observation => ({
  plotId,
  date: date.replace("2024", "2026"),
  floodedPct: Math.min(100, newWaterPct + 5),
  newWaterPct,
  meanVvDb: -8 - newWaterPct / 8,
  deltaVvDb: -newWaterPct / 8,
  qualityFlag: "ok",
  ...(cropStatus && { cropStatus }),
});

/** Passes on 10, 16, 22 and 28 August, then 3 and 9 September after the water has gone. */
export const demoObservations: Observation[] = [
  // Rahima: 80% on 22 and 28 August (6 days) meets the upper rule; the crop does not recover → both stages pay
  pass("rahima", "2024-08-10", 2),
  pass("rahima", "2024-08-16", 35),
  pass("rahima", "2024-08-22", 80),
  pass("rahima", "2024-08-28", 80),
  pass("rahima", "2024-09-03", 20, "not_growing"),
  pass("rahima", "2024-09-09", 5, "not_growing"),
  // Karim: 62% and 55% on 22 and 28 August meets the lower rule; the crop recovers → stage 1 only
  pass("karim", "2024-08-10", 0),
  pass("karim", "2024-08-16", 12),
  pass("karim", "2024-08-22", 62),
  pass("karim", "2024-08-28", 55),
  pass("karim", "2024-09-03", 8, "growing"),
  pass("karim", "2024-09-09", 2, "growing"),
  // Plot 7: stays dry
  pass("seven", "2024-08-10", 0),
  pass("seven", "2024-08-16", 1),
  pass("seven", "2024-08-22", 4),
  pass("seven", "2024-08-28", 3),
  pass("seven", "2024-09-03", 0),
  // Never planted: floods like Rahima's, but the cover never became active
  pass("empty", "2024-08-16", 30),
  pass("empty", "2024-08-22", 85),
  pass("empty", "2024-08-28", 82),
  pass("empty", "2024-09-03", 10),
];
