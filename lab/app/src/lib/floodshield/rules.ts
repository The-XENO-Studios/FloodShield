// The payout rules engine: turns radar observations of one plot into a claim decision.
// Pure functions with no database or network, so every decision can be re-run and explained.
//
// Two stages:
//   Stage 1 (decide):        the flood rule is met -> part of the payout at once, bank first.
//   Stage 2 (decideStage2):  after the water goes, the crop check decides whether the rest is paid.
// And no crop, no cover: a policy that never became active is sent to review instead of paying.

import type { IsoDate, Loan, Observation, PayoutRules, Policy, Taka } from "./types";

/** The rules shown on the website: 50% new water for 3 days pays half, 80% for 5 days pays the full cover. */
export const DEFAULT_RULES: PayoutRules = {
  version: "2026.2",
  tiers: [
    { minNewWaterPct: 50, minDays: 3, payoutPct: 50 },
    { minNewWaterPct: 80, minDays: 5, payoutPct: 100 },
  ],
  maxGapDays: 12,
  autoApproveUpTo: 25000,
  bankInstallments: 2,
  bankCapPct: 80,
  // placeholders until backed by BRRI / IRRI sources (see GUIDE.md, open questions)
  stage1Pct: 50,
  recoveryChecks: 2,
  recoveryWindowDays: 30,
};

const DAY = 86_400_000;
export const daysBetween = (a: IsoDate, b: IsoDate) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export interface FloodSpell {
  from: IsoDate; // first pass that saw the water
  to: IsoDate; // last pass that still saw it
  days: number;
  peakNewWaterPct: number;
}

/**
 * The longest spell during which the plot had at least `minNewWaterPct` new water.
 *
 * Counted conservatively: days count only between two passes in a row that BOTH show the water.
 * One wet pass on its own counts as 0 days. Unusable passes ("bad" quality) are skipped, and
 * passes more than `maxGapDays` apart break the spell, because nothing was seen in between.
 */
export function longestSpell(observations: Observation[], minNewWaterPct: number, maxGapDays: number): FloodSpell | null {
  const passes = observations.filter((o) => o.qualityFlag !== "bad").sort((a, b) => a.date.localeCompare(b.date));
  let best: FloodSpell | null = null;
  let start: Observation | null = null;
  let prev: Observation | null = null;
  let peak = 0;

  const close = () => {
    if (start && prev) {
      const spell = { from: start.date, to: prev.date, days: daysBetween(start.date, prev.date), peakNewWaterPct: peak };
      if (!best || spell.days > best.days || (spell.days === best.days && spell.peakNewWaterPct > best.peakNewWaterPct)) best = spell;
    }
    start = prev = null;
    peak = 0;
  };

  for (const o of passes) {
    const wet = o.newWaterPct >= minNewWaterPct;
    if (wet && prev && daysBetween(prev.date, o.date) > maxGapDays) close();
    if (wet) {
      start ??= o;
      prev = o;
      peak = Math.max(peak, o.newWaterPct);
    } else close();
  }
  close();
  return best;
}

/**
 * Splits one payment between the bank and the farmer. Across BOTH stages the bank gets at most the next few
 * installments, at most `bankCapPct` of the claim's full payout, and never more than the loan still owes.
 * The cap also applies to every single payment, so the farmer receives part of each one, stage 1 included.
 * `bankAlreadyPaid` is what the bank received in earlier stages of the same claim.
 */
export function splitPayout(
  payment: Taka,
  loan: Pick<Loan, "installment" | "outstanding">,
  rules: PayoutRules,
  fullPayout: Taka = payment,
  bankAlreadyPaid: Taka = 0,
) {
  const bankLimit = Math.min(loan.installment * rules.bankInstallments, Math.floor((fullPayout * rules.bankCapPct) / 100), loan.outstanding);
  const bankShare = Math.max(0, Math.min(payment, Math.floor((payment * rules.bankCapPct) / 100), bankLimit - bankAlreadyPaid));
  return {
    bankShare,
    farmerShare: payment - bankShare,
    installmentsCovered: loan.installment > 0 ? Math.floor((bankAlreadyPaid + bankShare) / loan.installment) : 0,
  };
}

export interface TierCheck {
  tierIndex: number;
  met: boolean;
  spell: FloodSpell | null;
}

export interface Decision {
  /** Index into rules.tiers of the highest tier met, or -1 when the flood rule was not met. */
  tierIndex: number;
  checks: TierCheck[];
  /** Last pass that still saw the water (for the tier met): stage 2's recovery check starts after it. */
  floodEndedOn: IsoDate | null;
  /** What the tier pays in total, over both stages. */
  fullPayout: Taka;
  /** Stage 1, due now. */
  payout: Taka;
  bankShare: Taka;
  farmerShare: Taka;
  installmentsCovered: number;
  needsReview: boolean;
  /** Plain reasons, in order, for the audit log and the plain-language explanation. */
  reasons: string[];
}

/** What an earlier stage-1 decision for the same plot and flood already paid (a higher tier upgrades it). */
export interface EarlierPayment {
  stage1Paid: Taka;
  bankPaid: Taka;
}

/** Stage 1: decides whether the flood rule is met, and what is paid at once. */
export function decide(
  observations: Observation[],
  policy: Pick<Policy, "sumInsured" | "seasonStart" | "seasonEnd" | "plotId" | "status">,
  loan: Pick<Loan, "installment" | "outstanding">,
  rules: PayoutRules = DEFAULT_RULES,
  earlier: EarlierPayment = { stage1Paid: 0, bankPaid: 0 },
): Decision {
  const reasons: string[] = [];
  const mine = observations.filter((o) => o.plotId === policy.plotId);
  const inSeason = mine.filter((o) => o.date >= policy.seasonStart && o.date <= policy.seasonEnd);
  if (mine.length > inSeason.length) reasons.push(`${mine.length - inSeason.length} pass(es) outside the policy season were ignored`);
  const bad = inSeason.filter((o) => o.qualityFlag === "bad").length;
  if (bad > 0) reasons.push(`${bad} unusable radar pass(es) were skipped`);

  const checks: TierCheck[] = rules.tiers.map((tier, tierIndex) => {
    const spell = longestSpell(inSeason, tier.minNewWaterPct, rules.maxGapDays);
    return { tierIndex, spell, met: !!spell && spell.days >= tier.minDays };
  });

  // the highest-paying tier that was met
  let tierIndex = -1;
  for (const c of checks) if (c.met && (tierIndex < 0 || rules.tiers[c.tierIndex].payoutPct > rules.tiers[tierIndex].payoutPct)) tierIndex = c.tierIndex;

  const none = { checks, floodEndedOn: null, fullPayout: 0, payout: 0, bankShare: 0, farmerShare: 0, installmentsCovered: 0 };
  if (tierIndex < 0) {
    const lowest = rules.tiers.reduce((a, b) => (a.minNewWaterPct <= b.minNewWaterPct ? a : b));
    const best = checks.find((c) => rules.tiers[c.tierIndex] === lowest)?.spell;
    reasons.push(
      best
        ? `No payout: ${lowest.minNewWaterPct}% new water lasted ${best.days} day(s); the rule needs ${lowest.minDays}`
        : `No payout: the plot never had ${lowest.minNewWaterPct}% new water on two passes in a row`,
    );
    return { tierIndex, ...none, needsReview: false, reasons };
  }

  const tier = rules.tiers[tierIndex];
  const spell = checks[tierIndex].spell!;
  reasons.push(
    `Rule met: at least ${tier.minNewWaterPct}% new water for ${spell.days} days (${spell.from} to ${spell.to}); the rule needs ${tier.minDays}`,
  );

  // no crop, no cover
  if (policy.status !== "active") {
    reasons.push("No crop was confirmed on this plot before the flood, so nothing is paid automatically: sent to the insurer for review");
    return { tierIndex, ...none, floodEndedOn: spell.to, needsReview: true, reasons };
  }

  const fullPayout = Math.min(Math.floor((policy.sumInsured * tier.payoutPct) / 100), policy.sumInsured);
  const stage1Total = Math.floor((fullPayout * rules.stage1Pct) / 100);
  const payout = Math.max(0, stage1Total - earlier.stage1Paid);
  if (earlier.stage1Paid > 0) reasons.push(`Upgrade of an earlier claim: ${earlier.stage1Paid} already paid in stage 1, ${payout} more due now`);
  reasons.push(`Stage 1 pays ${rules.stage1Pct}% of ${fullPayout} now; the rest depends on whether the crop recovers`);

  const split = splitPayout(payout, loan, rules, fullPayout, earlier.bankPaid);
  const needsReview = fullPayout > rules.autoApproveUpTo;
  reasons.push(needsReview ? `Over ${rules.autoApproveUpTo}: sent to the insurer for review` : "Approved automatically");

  return { tierIndex, checks, floodEndedOn: spell.to, fullPayout, payout, ...split, needsReview, reasons };
}

export type Stage2State = "waiting" | "crop_recovered" | "pay" | "review";

export interface Stage2Decision {
  state: Stage2State;
  payout: Taka;
  bankShare: Taka;
  farmerShare: Taka;
  installmentsCovered: number;
  /** The crop checks the decision was based on. */
  checksUsed: { date: IsoDate; cropStatus: "growing" | "not_growing" }[];
  reasons: string[];
}

/**
 * Stage 2: after the water has gone, the crop check decides the rest of the payout.
 * It waits for `recoveryChecks` usable crop checks after `floodEndedOn`. If every one of them shows the crop
 * growing, the crop recovered and nothing more is paid. If any shows it not growing, the rest is paid.
 * If not enough usable checks arrive within `recoveryWindowDays`, the insurer reviews it.
 */
export function decideStage2(
  claim: { plotId: string; floodEndedOn: IsoDate; fullPayout: Taka; stage1Paid: Taka; bankPaid: Taka },
  observations: Observation[],
  loan: Pick<Loan, "installment" | "outstanding">,
  today: IsoDate,
  rules: PayoutRules = DEFAULT_RULES,
): Stage2Decision {
  const usable = observations
    .filter((o) => o.plotId === claim.plotId && o.date > claim.floodEndedOn && o.qualityFlag !== "bad")
    .filter((o): o is Observation & { cropStatus: "growing" | "not_growing" } => o.cropStatus === "growing" || o.cropStatus === "not_growing")
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, rules.recoveryChecks);
  const checksUsed = usable.map((o) => ({ date: o.date, cropStatus: o.cropStatus }));
  const nothing = { payout: 0, bankShare: 0, farmerShare: 0, installmentsCovered: 0, checksUsed };

  if (usable.length < rules.recoveryChecks) {
    const waited = daysBetween(claim.floodEndedOn, today);
    return waited > rules.recoveryWindowDays
      ? { state: "review", ...nothing, reasons: [`Only ${usable.length} clear crop check(s) in ${waited} days after the water went; the insurer reviews the rest of the payout`] }
      : { state: "waiting", ...nothing, reasons: [`Waiting for crop checks after the water went: ${usable.length} of ${rules.recoveryChecks} so far`] };
  }

  if (usable.every((o) => o.cropStatus === "growing")) {
    return { state: "crop_recovered", ...nothing, reasons: [`The crop was growing again on ${checksUsed.map((c) => c.date).join(" and ")}: it recovered, so stage 2 pays nothing more`] };
  }

  const payout = Math.max(0, claim.fullPayout - claim.stage1Paid);
  const failed = usable.filter((o) => o.cropStatus === "not_growing").map((o) => o.date);
  return {
    state: "pay",
    payout,
    ...splitPayout(payout, loan, rules, claim.fullPayout, claim.bankPaid),
    checksUsed,
    reasons: [`The crop did not recover (no growth seen on ${failed.join(" and ")}): stage 2 pays the remaining ${payout}`],
  };
}
