import { type Apartment, rentPerPerson } from "./apartment.ts";
import type { FloorPlan } from "./listings.ts";
import { formatMoney } from "./format.ts";
import { coveredUtilities, type LandlordUtilities } from "./landlordUtilities.ts";

/**
 * True monthly cost: one person's rent plus their share of typical utilities, so apartments can be
 * compared fairly once everything is counted. The amounts are estimates for Champaign-Urbana (the
 * university's Off-Campus Community Living guide, and a Citizens Utility Board diary of real Urbana
 * bills: about 361 kWh of electricity a month); bills for the whole apartment are split among its
 * bedrooms, and a studio counts as one person. For a saved apartment, the person can adjust them:
 * utilities included in rent, their own amounts, parking, and fees.
 */
export type UtilityKey = "electric" | "gas" | "internet" | "water";

export const UTILITIES: { key: UtilityKey; label: string; perApartment?: number; perPerson?: number }[] = [
  { key: "electric", label: "Electric", perApartment: 60 },
  { key: "gas", label: "Gas (heat)", perApartment: 40 },
  { key: "internet", label: "Internet", perApartment: 35 },
  { key: "water", label: "Water & trash", perPerson: 20 },
];

/** What someone changed about a saved apartment's costs; every amount is per person, per month (one-time fees aside). */
export interface CostAdjustments {
  /** Utilities included in the rent, so they cost nothing extra. */
  included: UtilityKey[];
  /** Their own amount for a utility, in place of the estimate. */
  amounts: Partial<Record<UtilityKey, number>>;
  parking: number;
  /** Other monthly fees, like an amenity fee. */
  monthlyFees: number;
  /** Application, admin, and move-in fees, spread over the lease. */
  oneTimeFees: number;
  leaseMonths: number;
}

export const NO_ADJUSTMENTS: CostAdjustments = { included: [], amounts: {}, parking: 0, monthlyFees: 0, oneTimeFees: 0, leaseMonths: 12 };

/** The most any one cost may be, so a typo can't make an apartment cost a fortune. */
export const MAX_COST = 5000;
export const MAX_ONE_TIME_FEES = 10_000;
export const MAX_LEASE_MONTHS = 24;

export interface CostItem {
  label: string;
  /** Dollars a month, for one person (0 when included in rent). */
  amount: number;
  /** Included in the rent, so it's shown but not added. */
  included?: boolean;
  /** Paid for by the landlord's utility fee, which is an item of its own. */
  inFee?: boolean;
  /** The person's own amount rather than the estimate. */
  yours?: boolean;
  /** Extra words after the amount, e.g. "($300 over 12 months)". */
  detail?: string;
}

export interface TrueCost {
  /** One person's rent a month. */
  rent: number;
  /** How many people the apartment's bills are split among (0 for a studio). */
  bedrooms: number;
  /** Each utility, then any parking and fees. */
  items: CostItem[];
  /** Rent plus everything else, a month, for one person. */
  total: number;
  /** Whether the person changed anything from the estimates. */
  adjusted: boolean;
  /** What the landlord's site says about utilities; absent for an apartment someone typed in. */
  utilities?: LandlordUtilities;
}

/** One person's share of each typical utility, in whole dollars. */
export function utilityEstimates(bedrooms: number | null): CostItem[] {
  const people = Math.max(1, bedrooms ?? 1);
  return UTILITIES.map(({ label, perApartment, perPerson }) => ({
    label,
    amount: Math.round(perPerson ?? (perApartment ?? 0) / people),
  }));
}

/** The estimate for one utility, per person, for an apartment with this many bedrooms. */
export function utilityEstimate(key: UtilityKey, bedrooms: number | null): number {
  return utilityEstimates(bedrooms)[UTILITIES.findIndex((utility) => utility.key === key)].amount;
}

export function isAdjusted(adjustments: CostAdjustments): boolean {
  return (
    adjustments.included.length > 0 ||
    Object.keys(adjustments.amounts).length > 0 ||
    adjustments.parking > 0 ||
    adjustments.monthlyFees > 0 ||
    adjustments.oneTimeFees > 0 ||
    adjustments.leaseMonths !== NO_ADJUSTMENTS.leaseMonths
  );
}

/** Where an apartment's costs start: the person's own once they've set any, or else what the landlord includes in the rent. */
export function startingCosts(adjustments: CostAdjustments, includedInRent: UtilityKey[]): CostAdjustments {
  return isAdjusted(adjustments) ? adjustments : { ...adjustments, included: includedInRent };
}

function trueCost(rent: number, bedrooms: number, own: CostAdjustments, landlord?: LandlordUtilities): TrueCost {
  const adjustments = startingCosts(own, landlord ? coveredUtilities(landlord) : []);
  const fee = landlord?.fee ?? null;
  const utilities = UTILITIES.map(({ key, label: usualLabel }): CostItem => {
    // Trash that's in the fee isn't also in the water bill.
    const label = key === "water" && /trash/i.test(fee?.description ?? "") ? "Water" : usualLabel;
    if (adjustments.included.includes(key)) {
      return { label, amount: 0, included: true, ...(fee?.covers.includes(key) ? { inFee: true } : {}) };
    }
    const yours = adjustments.amounts[key];
    return yours === undefined ? { label, amount: utilityEstimate(key, bedrooms) } : { label, amount: yours, yours: true };
  });
  const extras: CostItem[] = [];
  if (fee) {
    extras.push({ label: "Landlord's utility fee", amount: fee.amount, ...(fee.description ? { detail: `(${fee.description})` } : {}) });
  }
  if (adjustments.parking > 0) {
    extras.push({ label: "Parking", amount: adjustments.parking });
  }
  if (adjustments.monthlyFees > 0) {
    extras.push({ label: "Other monthly fees", amount: adjustments.monthlyFees });
  }
  if (adjustments.oneTimeFees > 0) {
    extras.push({
      label: "One-time fees",
      amount: Math.round(adjustments.oneTimeFees / adjustments.leaseMonths),
      detail: `(${dollars(adjustments.oneTimeFees)} over ${adjustments.leaseMonths} months)`,
    });
  }
  const items = [...utilities, ...extras];
  return { rent, bedrooms, items, total: rent + items.reduce((sum, item) => sum + item.amount, 0), adjusted: isAdjusted(own), ...(landlord ? { utilities: landlord } : {}) };
}

/** The lowest true monthly cost among a building's floor plans (each with its own share of the bills), or null when none has both a rent and a bedroom count. */
export function trueCostOfPlans(plans: FloorPlan[], adjustments: CostAdjustments = NO_ADJUSTMENTS, landlord?: LandlordUtilities): TrueCost | null {
  const costs = plans.flatMap((plan) => (plan.rentPerBedMin !== null && plan.bedrooms !== null ? [trueCost(plan.rentPerBedMin, plan.bedrooms, adjustments, landlord)] : []));
  return costs.reduce<TrueCost | null>((lowest, cost) => (lowest === null || cost.total < lowest.total ? cost : lowest), null);
}

/** An apartment's true monthly cost per person, or null without a rent or a bedroom count (rather than a guess). A building saved from the map carries its own, from its floor plans. */
export function trueCostOfApartment(apartment: Apartment): TrueCost | null {
  if (apartment.trueCost !== undefined) {
    return apartment.trueCost;
  }
  const rent = rentPerPerson(apartment);
  return rent === null || apartment.bedrooms === null ? null : trueCost(rent, apartment.bedrooms, NO_ADJUSTMENTS);
}

/** A number from 0 up to the most that makes sense, or null. */
function amountUpTo(value: unknown, most: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= most ? Math.round(value) : null;
}

/** Adjustments as read back from the database, keeping only sensible values (anything else is the estimate). */
export function cleanAdjustments(raw: unknown): CostAdjustments {
  const data = (raw ?? {}) as Partial<Record<keyof CostAdjustments, unknown>>;
  const keys = UTILITIES.map((utility) => utility.key);
  const included = Array.isArray(data.included) ? keys.filter((key) => (data.included as unknown[]).includes(key)) : [];
  const amounts: Partial<Record<UtilityKey, number>> = {};
  for (const key of keys) {
    const amount = amountUpTo((data.amounts as Record<string, unknown> | undefined)?.[key], MAX_COST);
    if (amount !== null) {
      amounts[key] = amount;
    }
  }
  const lease = amountUpTo(data.leaseMonths, MAX_LEASE_MONTHS);
  return {
    included,
    amounts,
    parking: amountUpTo(data.parking, MAX_COST) ?? 0,
    monthlyFees: amountUpTo(data.monthlyFees, MAX_COST) ?? 0,
    oneTimeFees: amountUpTo(data.oneTimeFees, MAX_ONE_TIME_FEES) ?? 0,
    leaseMonths: lease && lease >= 1 ? lease : NO_ADJUSTMENTS.leaseMonths,
  };
}

export const dollars = formatMoney;

/** "electric, gas and water", for the middle of a sentence. */
function listUtilities(keys: UtilityKey[]): string {
  return keys.length > 1 ? `${keys.slice(0, -1).join(", ")} and ${keys.at(-1)}` : keys.join("");
}

/** Under the breakdown: who the landlord's site says pays for utilities, and that the amounts are estimates. */
function costNote({ adjusted, items, bedrooms, utilities }: TrueCost): string {
  if (!adjusted && items.every((item) => item.included)) {
    return "The landlord includes utilities in the rent.";
  }
  const typical = `typical Champaign costs${bedrooms > 1 ? `, split ${bedrooms} ways` : " for one person"}.`;
  if (!utilities) {
    return `Utilities are ${typical}`;
  }
  if (utilities.youPay.length) {
    return `The landlord's site says you pay for ${listUtilities(utilities.youPay)}. Amounts are ${typical}`;
  }
  const unsaid = coveredUtilities(utilities).length ? "who pays for the other utilities" : "which utilities you pay";
  return `We don't know ${unsaid} here, so ask the landlord. Amounts are ${typical}`;
}

/**
 * "About $1,139/month with utilities" ("From about…" for a building's cheapest floor plan, or just "$1,139" in Compare),
 * which opens to show the rent, each utility, and any parking and fees. With the person's own costs,
 * it says so, and marks what they changed.
 */
export function buildTrueCost(cost: TrueCost, lead: "About" | "From about" | null): HTMLDetailsElement {
  const details = document.createElement("details");
  details.className = "true-cost";
  details.dataset.adjusted = String(cost.adjusted);
  const summary = document.createElement("summary");
  // In Compare's narrow column, just the amount; elsewhere, a sentence.
  summary.textContent = lead ? `${lead} ${dollars(cost.total)}/month with ${cost.adjusted ? "your costs" : "utilities"}` : dollars(cost.total);
  const list = document.createElement("ul");
  list.className = "true-cost__items";
  for (const item of [{ label: "Rent", amount: cost.rent } as CostItem, ...cost.items]) {
    const line = document.createElement("li");
    line.textContent = item.included
      ? `${item.label}: ${item.inFee ? "in the utility fee" : "included in rent"}`
      : [`${item.label} ${dollars(item.amount)}`, item.yours ? "(yours)" : "", item.detail ?? ""].filter(Boolean).join(" ");
    list.append(line);
  }
  const note = document.createElement("p");
  note.className = "true-cost__note";
  note.textContent = costNote(cost);
  details.append(summary, list, note);
  return details;
}
