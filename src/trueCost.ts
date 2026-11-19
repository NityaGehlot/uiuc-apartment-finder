import { type Apartment, rentPerPerson } from "./apartment.ts";
import type { FloorPlan } from "./listings.ts";

/**
 * True monthly cost: one person's rent plus their share of typical utilities, so apartments can be
 * compared fairly once everything is counted. The amounts are estimates for Champaign-Urbana (the
 * university's Off-Campus Community Living guide, and a Citizens Utility Board diary of real Urbana
 * bills: about 361 kWh of electricity a month); bills for the whole apartment are split among its
 * bedrooms, and a studio counts as one person.
 */
const UTILITIES: { label: string; perApartment?: number; perPerson?: number }[] = [
  { label: "Electric", perApartment: 60 },
  { label: "Gas (heat)", perApartment: 40 },
  { label: "Internet", perApartment: 35 },
  { label: "Water & trash", perPerson: 20 },
];

export interface CostItem {
  label: string;
  /** Dollars a month, for one person. */
  amount: number;
}

export interface TrueCost {
  /** One person's rent a month. */
  rent: number;
  /** How many people the apartment's bills are split among (0 for a studio). */
  bedrooms: number;
  utilities: CostItem[];
  /** Rent plus utilities, a month, for one person. */
  total: number;
}

/** One person's share of each typical utility, in whole dollars. */
export function utilityEstimates(bedrooms: number | null): CostItem[] {
  const people = Math.max(1, bedrooms ?? 1);
  return UTILITIES.map(({ label, perApartment, perPerson }) => ({
    label,
    amount: Math.round(perPerson ?? (perApartment ?? 0) / people),
  }));
}

function trueCost(rent: number, bedrooms: number): TrueCost {
  const utilities = utilityEstimates(bedrooms);
  return { rent, bedrooms, utilities, total: rent + utilities.reduce((sum, item) => sum + item.amount, 0) };
}

/** The lowest true monthly cost among a building's floor plans (each with its own share of the bills), or null when none has both a rent and a bedroom count. */
export function trueCostOfPlans(plans: FloorPlan[]): TrueCost | null {
  const costs = plans.flatMap((plan) => (plan.rentPerBedMin !== null && plan.bedrooms !== null ? [trueCost(plan.rentPerBedMin, plan.bedrooms)] : []));
  return costs.reduce<TrueCost | null>((lowest, cost) => (lowest === null || cost.total < lowest.total ? cost : lowest), null);
}

/** An apartment's true monthly cost per person, or null without a rent or a bedroom count (rather than a guess). A building saved from the map carries its own, from its floor plans. */
export function trueCostOfApartment(apartment: Apartment): TrueCost | null {
  if (apartment.trueCost !== undefined) {
    return apartment.trueCost;
  }
  const rent = rentPerPerson(apartment);
  return rent === null || apartment.bedrooms === null ? null : trueCost(rent, apartment.bedrooms);
}

const dollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;

/**
 * "About $1,139/month with utilities" ("From about…" for a building's cheapest floor plan, or just "$1,139" in Compare),
 * which opens to show the rent, each utility, and how the bills were split.
 */
export function buildTrueCost(cost: TrueCost, lead: "About" | "From about" | null): HTMLDetailsElement {
  const details = document.createElement("details");
  details.className = "true-cost";
  const summary = document.createElement("summary");
  // In Compare's narrow column, just the amount; elsewhere, a sentence.
  summary.textContent = lead ? `${lead} ${dollars(cost.total)}/month with utilities` : dollars(cost.total);
  const list = document.createElement("ul");
  list.className = "true-cost__items";
  for (const { label, amount } of [{ label: "Rent", amount: cost.rent }, ...cost.utilities]) {
    const item = document.createElement("li");
    item.textContent = `${label} ${dollars(amount)}`;
    list.append(item);
  }
  const note = document.createElement("p");
  note.className = "true-cost__note";
  note.textContent = `Utilities are typical Champaign costs${cost.bedrooms > 1 ? `, split ${cost.bedrooms} ways` : " for one person"}.`;
  details.append(summary, list, note);
  return details;
}
