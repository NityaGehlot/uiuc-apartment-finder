import { type Apartment, rentPerPerson } from "./apartment.ts";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const withCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A price as written out: "$1,025" for whole dollars, and always two decimal places with cents: "$707.50". */
export function formatMoney(amount: number): string {
  return Number.isInteger(amount) ? dollars.format(amount) : withCents.format(amount);
}

/** Whole dollars, as Compare's columns and the map's price pins show them: "$708" for $707.50. */
export function formatDollars(amount: number | null): string {
  return amount === null ? "—" : dollars.format(amount);
}

export function formatRentPerPerson(apartment: Apartment): string {
  const perPerson = rentPerPerson(apartment);
  return perPerson === null ? "Rent not listed" : `${dollars.format(perPerson)}/person`;
}

export function formatBedrooms(bedrooms: number | null): string {
  if (bedrooms === null) {
    return "—";
  }
  return bedrooms === 0 ? "Studio" : String(bedrooms);
}
