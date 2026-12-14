// FloodShield's core records. Plain data with no framework code, so the same types are used by the
// rules engine, the database layer, the API routes and the dashboard.
// Money is whole taka (integers). Dates are "YYYY-MM-DD" strings (Bangladesh calendar days).

export type IsoDate = string;
export type Taka = number;

export type Crop = "aman" | "boro" | "aus";

export interface Farmer {
  id: string;
  name: string;
  nameBn?: string;
  phone: string; // for the Bangla SMS and the bKash payout
  bkash: string;
  gender: "female" | "male" | "other"; // SDG reporting: share of women covered
  village: string;
  upazila: string;
  district: string;
}

/** A field, drawn by the field officer. Coordinates are [longitude, latitude] (GeoJSON order). */
export interface Plot {
  id: string;
  farmerId: string;
  label: string;
  polygon: [number, number][];
  areaDecimal: number; // local land unit; 1 decimal ≈ 40.5 m²
  crop: Crop;
  plantedOn: IsoDate;
}

export interface Loan {
  id: string;
  farmerId: string;
  bank: string;
  principal: Taka;
  installment: Taka; // one monthly installment
  outstanding: Taka;
  issuedOn: IsoDate;
}

/**
 * No crop, no cover: a policy starts as "waiting_for_crop" and becomes "active" only when a crop is seen on the
 * plot, by radar (the rice growth curve) or by a field officer's photo.
 */
export type PolicyStatus = "waiting_for_crop" | "active" | "ended";

/** Flood cover sold with a loan. The premium is paid inside the loan. */
export interface Policy {
  id: string;
  plotId: string;
  loanId: string;
  insurer: string;
  sumInsured: Taka;
  premium: Taka;
  seasonStart: IsoDate;
  seasonEnd: IsoDate;
  rulesVersion: string; // the payout rules in force when the policy was sold
  status: PolicyStatus;
  cropConfirmedOn?: IsoDate;
  cropConfirmedBy?: "radar" | "field_officer";
}

export interface PayoutTier {
  minNewWaterPct: number; // share of the plot under new water, 0–100
  minDays: number; // days in a row, counted only between radar passes that agree
  payoutPct: number; // share of the sum insured, 0–100
}

/** Versioned, so a claim can always be checked against the exact rules it was decided by. */
export interface PayoutRules {
  version: string;
  tiers: PayoutTier[];
  /** Two passes further apart than this do not count as "in a row" (nothing was seen in between). */
  maxGapDays: number;
  /** Claims up to this amount are approved automatically; larger ones go to the insurer. */
  autoApproveUpTo: Taka;
  /** How many upcoming installments the payout pays to the bank first. */
  bankInstallments: number;
  /** The bank never takes more than this share of a payout, so the farmer always receives some. */
  bankCapPct: number;
  /**
   * Two-stage payout. Stage 1 (fast relief) pays this share of the tier's payout as soon as the flood rule is met;
   * stage 2 pays the rest only if the crop does not recover after the water goes down.
   * PLACEHOLDER VALUES: to be backed by sources (BRRI / IRRI submergence research) before they are shown as final.
   */
  stage1Pct: number;
  /** Stage 2 waits for this many usable crop checks after the water has gone. */
  recoveryChecks: number;
  /** If that many usable checks have not come within this many days after the water went, the claim goes to review. */
  recoveryWindowDays: number;
}

/** What the radar crop check saw on one plot on one pass: the rice growth curve continuing, or not. */
export type CropStatus = "growing" | "not_growing" | "unclear";

export type QualityFlag = "ok" | "partial" | "bad";

/** One plot on one radar pass, produced by the AI pipeline (see contract.ts). */
export interface Observation {
  plotId: string;
  date: IsoDate;
  floodedPct: number; // all water on the plot, 0–100
  newWaterPct: number; // water that was not there in the dry baseline, 0–100
  meanVvDb: number;
  deltaVvDb: number; // change from the baseline; flooding makes radar darker (negative)
  qualityFlag: QualityFlag;
  /** From the crop check, when the pipeline ran it for this pass. */
  cropStatus?: CropStatus;
}

export type ClaimStatus = "approved" | "review" | "paid" | "rejected" | "appealed";

export interface Claim {
  id: string;
  policyId: string;
  plotId: string;
  eventId: string; // one claim per plot per flood event
  runId: string; // the pipeline run whose observations triggered it
  rulesVersion: string;
  tierIndex: number;
  newWaterPct: number;
  floodDays: number;
  floodEndedOn: IsoDate; // last pass that still saw the water: the recovery check starts after it
  fullPayout: Taka; // what the tier pays in total, over both stages
  stage1: { payout: Taka; bankShare: Taka; farmerShare: Taka; paidOn?: IsoDate };
  stage2?: { payout: Taka; bankShare: Taka; farmerShare: Taka; paidOn?: IsoDate; outcome: "paid" | "crop_recovered" };
  status: ClaimStatus;
  openedOn: IsoDate;
}

export interface AuditEntry {
  at: string; // ISO timestamp
  actor: string; // user id, or "system"
  action: string;
  target: string;
  detail?: Record<string, unknown>;
}
