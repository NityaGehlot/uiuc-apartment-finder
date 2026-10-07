import { type Apartment, rentPerPerson } from "./apartment.ts";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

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
