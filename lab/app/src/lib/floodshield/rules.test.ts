import { describe, expect, it } from "vitest";
import { demoLoans, demoObservations, demoPolicies } from "./demo-data";
import { DEFAULT_RULES, decide, decideStage2, longestSpell, splitPayout } from "./rules";
import type { CropStatus, Observation, QualityFlag } from "./types";

const obs = (date: string, newWaterPct: number, qualityFlag: QualityFlag = "ok", cropStatus?: CropStatus): Observation => ({
  plotId: "p",
  date,
  floodedPct: newWaterPct,
  newWaterPct,
  meanVvDb: -15,
  deltaVvDb: -5,
  qualityFlag,
  ...(cropStatus && { cropStatus }),
});

/** Stage 1, then stage 2 a few days after the last demo pass. */
function bothStages(plot: keyof typeof demoPolicies, observations = demoObservations) {
  const s1 = decide(observations, demoPolicies[plot], demoLoans[plot]);
  const s2 = decideStage2(
    { plotId: plot, floodEndedOn: s1.floodEndedOn!, fullPayout: s1.fullPayout, stage1Paid: s1.payout, bankPaid: s1.bankShare },
    observations,
    demoLoans[plot],
    "2026-09-12",
  );
  return { s1, s2, bank: s1.bankShare + s2.bankShare, farmer: s1.farmerShare + s2.farmerShare };
}

describe("longestSpell: flood days are counted conservatively", () => {
  it("counts days only between two passes in a row that both see the water", () => {
    const s = longestSpell([obs("2026-08-10", 90), obs("2026-08-16", 90), obs("2026-08-22", 10)], 50, 12);
    expect(s).toMatchObject({ from: "2026-08-10", to: "2026-08-16", days: 6 });
  });

  it("gives one wet pass on its own zero days", () => {
    expect(longestSpell([obs("2026-08-10", 5), obs("2026-08-16", 95), obs("2026-08-22", 5)], 50, 12)?.days).toBe(0);
  });

  it("breaks the spell when passes are too far apart to know what happened between them", () => {
    expect(longestSpell([obs("2026-08-01", 90), obs("2026-08-25", 90)], 50, 12)?.days).toBe(0);
  });

  it("skips unusable passes instead of letting them break or extend a spell", () => {
    expect(longestSpell([obs("2026-08-10", 90), obs("2026-08-13", 0, "bad"), obs("2026-08-16", 90)], 50, 12)?.days).toBe(6);
  });

  it("keeps the longest of several spells, whatever the input order", () => {
    const s = longestSpell(
      [obs("2026-09-10", 90), obs("2026-08-04", 90), obs("2026-08-10", 90), obs("2026-08-16", 0), obs("2026-09-04", 90), obs("2026-08-22", 90)],
      50,
      12,
    );
    expect(s).toMatchObject({ from: "2026-08-04", to: "2026-08-10", days: 6 });
  });
});

describe("the website's demo plots, over both stages", () => {
  it("Rahima: the upper rule; half now (৳8,000 of it to the bank), the rest when the crop does not recover", () => {
    const { s1, s2, bank, farmer } = bothStages("rahima");
    expect(s1).toMatchObject({ tierIndex: 1, fullPayout: 20000, payout: 10000, bankShare: 8000, farmerShare: 2000, installmentsCovered: 2, floodEndedOn: "2026-08-28" });
    expect(s2).toMatchObject({ state: "pay", payout: 10000, bankShare: 0, farmerShare: 10000 });
    // the same totals the website shows: ৳20,000, ৳8,000 to the bank
    expect({ bank, farmer }).toEqual({ bank: 8000, farmer: 12000 });
  });

  it("Karim: the lower rule; his crop recovers, so only stage 1 is paid, and he still gets part of it", () => {
    const { s1, s2 } = bothStages("karim");
    expect(s1).toMatchObject({ tierIndex: 0, fullPayout: 7500, payout: 3750, bankShare: 3000, farmerShare: 750 });
    expect(s2).toMatchObject({ state: "crop_recovered", payout: 0 });
    expect(s2.reasons[0]).toMatch(/recovered/);
  });

  it("Karim, if his crop had not recovered: the website's totals (৳7,500, ৳6,000 to the bank)", () => {
    const failed = demoObservations.map((o) => (o.plotId === "karim" && o.cropStatus ? { ...o, cropStatus: "not_growing" as const } : o));
    expect(bothStages("karim", failed)).toMatchObject({ bank: 6000, farmer: 1500 });
  });

  it("Plot 7: stays dry, no claim, and says why", () => {
    const d = decide(demoObservations, demoPolicies.seven, demoLoans.seven);
    expect(d).toMatchObject({ tierIndex: -1, payout: 0, needsReview: false });
    expect(d.reasons.at(-1)).toMatch(/never had 50% new water/);
  });

  it("never planted: the flood rule is met, but no crop was seen, so nothing is paid automatically", () => {
    const d = decide(demoObservations, demoPolicies.empty, demoLoans.empty);
    expect(d).toMatchObject({ tierIndex: 1, fullPayout: 0, payout: 0, needsReview: true });
    expect(d.reasons.at(-1)).toMatch(/No crop was confirmed/);
  });
});

describe("stage 2: the crop check", () => {
  const claim = { plotId: "p", floodEndedOn: "2026-08-28", fullPayout: 20000, stage1Paid: 10000, bankPaid: 8000 };
  const loan = { installment: 4000, outstanding: 40000 };

  it("waits until enough crop checks have come in", () => {
    expect(decideStage2(claim, [obs("2026-09-03", 0, "ok", "not_growing")], loan, "2026-09-05").state).toBe("waiting");
  });

  it("sends the claim to review when the checks do not come in time", () => {
    expect(decideStage2(claim, [], loan, "2026-10-10")).toMatchObject({ state: "review", payout: 0 });
  });

  it("ignores unclear checks, unusable passes and checks from during the flood", () => {
    const d = decideStage2(
      claim,
      [obs("2026-08-22", 90, "ok", "not_growing"), obs("2026-09-03", 0, "ok", "unclear"), obs("2026-09-06", 0, "bad", "not_growing"), obs("2026-09-09", 0, "ok", "growing"), obs("2026-09-15", 0, "ok", "growing")],
      loan,
      "2026-09-16",
    );
    expect(d.checksUsed.map((c) => c.date)).toEqual(["2026-09-09", "2026-09-15"]);
    expect(d.state).toBe("crop_recovered");
  });

  it("pays the rest when any of the checks shows the crop not growing", () => {
    const d = decideStage2(claim, [obs("2026-09-03", 0, "ok", "growing"), obs("2026-09-09", 0, "ok", "not_growing")], loan, "2026-09-10");
    expect(d).toMatchObject({ state: "pay", payout: 10000 });
  });
});

describe("decide: safeguards", () => {
  const policy = { plotId: "p", sumInsured: 20000, seasonStart: "2026-07-01", seasonEnd: "2026-11-30", status: "active" as const };
  const loan = { installment: 4000, outstanding: 40000 };
  const wet = [obs("2026-08-10", 90), obs("2026-08-16", 90)];

  it("ignores passes outside the policy season", () => {
    const d = decide([obs("2026-12-10", 90), obs("2026-12-16", 90)], policy, loan);
    expect(d.payout).toBe(0);
    expect(d.reasons[0]).toMatch(/outside the policy season/);
  });

  it("upgrades an earlier stage-1 payment for the same flood instead of paying twice", () => {
    expect(decide(wet, policy, loan, DEFAULT_RULES, { stage1Paid: 5000, bankPaid: 4000 })).toMatchObject({ payout: 5000, bankShare: 4000, farmerShare: 1000 });
  });

  it("never pays more than the cover, even with a misconfigured tier", () => {
    const rules = { ...DEFAULT_RULES, tiers: [{ minNewWaterPct: 50, minDays: 3, payoutPct: 150 }] };
    expect(decide(wet, policy, loan, rules).fullPayout).toBe(20000);
  });

  it("sends large claims to the insurer for review", () => {
    expect(decide(wet, { ...policy, sumInsured: 60000 }, loan).needsReview).toBe(true);
  });

  it("does not use other plots' observations", () => {
    expect(decide(wet.map((o) => ({ ...o, plotId: "other" })), policy, loan).payout).toBe(0);
  });
});

describe("splitPayout: the bank is paid first, within limits", () => {
  it("caps the bank's share of each payment so the farmer always receives part", () => {
    expect(splitPayout(5000, { installment: 4000, outstanding: 40000 }, DEFAULT_RULES)).toEqual({ bankShare: 4000, farmerShare: 1000, installmentsCovered: 1 });
  });

  it("never takes more than the loan still owes", () => {
    expect(splitPayout(20000, { installment: 4000, outstanding: 3000 }, DEFAULT_RULES).bankShare).toBe(3000);
  });

  it("never lets the bank's total over both stages go above its limit", () => {
    for (const [full, installment] of [[20000, 4000], [7500, 3000], [12500, 9000], [3000, 5000]]) {
      const loan = { installment, outstanding: installment * 10 };
      const stage1 = Math.floor(full / 2);
      const a = splitPayout(stage1, loan, DEFAULT_RULES, full);
      const b = splitPayout(full - stage1, loan, DEFAULT_RULES, full, a.bankShare);
      expect(a.bankShare + b.bankShare).toBeLessThanOrEqual(Math.min(installment * 2, full * 0.8));
      expect(a.farmerShare).toBeGreaterThan(0);
    }
  });
});
