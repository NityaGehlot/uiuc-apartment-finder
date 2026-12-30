import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import type { UtilityKey } from "./trueCost.ts";

/**
 * Who pays for which utilities, as a landlord's own page says it: what's in the rent, what the tenant
 * pays, and a flat utility fee charged on top. Anything the page doesn't say is left out, never guessed,
 * and the monthly cost (src/trueCost.ts) uses its estimates for the rest.
 */
export interface LandlordUtilities {
  included: UtilityKey[];
  youPay: UtilityKey[];
  fee: UtilityFee | null;
}

export interface UtilityFee {
  /** Dollars a month per bed. */
  amount: number;
  /** The utilities it pays for, so their estimates aren't added too. */
  covers: UtilityKey[];
  /** What the landlord says it's for, e.g. "Internet, Trash, Recycling and UC Sanitary". */
  description: string;
}

/** How each utility is written on landlords' pages. */
const WORDS: Record<UtilityKey, RegExp> = {
  electric: /\belectric/i,
  gas: /\bgas\b/i,
  internet: /\binternet\b|\bwi-?fi\b/i,
  water: /\bwater\b/i,
};
const KEYS = Object.keys(WORDS) as UtilityKey[];

/** The most a monthly utility fee could sensibly be, so a misread page can't add a fortune. */
const MAX_FEE = 500;

function utilitiesIn(text: string): UtilityKey[] {
  return KEYS.filter((key) => WORDS[key].test(text));
}

/** What a building's own page says about utilities, or null when it doesn't. */
export function findUtilities(markdown: string): LandlordUtilities | null {
  const fee = markdown.match(/Utility Fee of \$(\d+(?:\.\d+)?) per bed\b[^\n]*? for ([^\n]+)/i);
  return cleanUtilities({
    included: utilitiesIn(markdown.match(/Price Includes ([^\n]+)/i)?.[1] ?? ""),
    youPay: utilitiesIn(markdown.match(/Tenant pays ([^\n]+)/i)?.[1] ?? ""),
    fee: fee && { amount: Number(fee[1]), covers: utilitiesIn(fee[2]), description: fee[2].trim() },
  });
}

function knownKeys(value: unknown): UtilityKey[] {
  return Array.isArray(value) ? KEYS.filter((key) => value.includes(key)) : [];
}

function cleanFee(value: unknown): UtilityFee | null {
  const fee = (value ?? {}) as Partial<Record<keyof UtilityFee, unknown>>;
  if (typeof fee.amount !== "number" || !(fee.amount > 0 && fee.amount <= MAX_FEE)) {
    return null;
  }
  return { amount: fee.amount, covers: knownKeys(fee.covers), description: typeof fee.description === "string" ? fee.description.slice(0, 120) : "" };
}

/** Utility facts as read back from the data file, keeping only what makes sense; null when nothing does. */
export function cleanUtilities(value: unknown): LandlordUtilities | null {
  const raw = (value ?? {}) as Partial<Record<keyof LandlordUtilities, unknown>>;
  const utilities = { included: knownKeys(raw.included), youPay: knownKeys(raw.youPay), fee: cleanFee(raw.fee) };
  return utilities.included.length || utilities.youPay.length || utilities.fee ? utilities : null;
}

/** What's known about a building's utilities: facts typed in by hand first, then its landlord's page. */
export function landlordUtilities({ details, listing }: Pick<BuildingWithDetails, "details" | "listing">): LandlordUtilities {
  return {
    included: details.utilitiesIncluded ?? listing?.utilities?.included ?? [],
    youPay: details.utilitiesYouPay ?? listing?.utilities?.youPay ?? [],
    fee: listing?.utilities?.fee ?? null,
  };
}

/** The utilities that cost nothing beyond the rent and any utility fee. */
export function coveredUtilities({ included, fee }: LandlordUtilities): UtilityKey[] {
  return KEYS.filter((key) => included.includes(key) || fee?.covers.includes(key));
}
