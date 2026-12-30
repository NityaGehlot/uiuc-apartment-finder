import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { formatDollars } from "./format.ts";
import { rentPerBedRange } from "./listings.ts";

/**
 * The bar under an apartment's price: where its lowest rent per bed falls between the cheapest and the
 * most expensive apartment in the app, with the price range the person is looking for marked on it.
 */
export interface RentScale {
  /** The lowest and highest "From" price of any apartment in the app. */
  lowest: number;
  highest: number;
  /** The price range picked under Search; null on either end means open. */
  wantedFrom: number | null;
  wantedTo: number | null;
}

/** An apartment's "From" price per bed: its landlord's cheapest open layout, or the one typed in by hand. */
export function lowestRent(building: BuildingWithDetails): number | null {
  return rentPerBedRange(building.listing)?.min ?? building.details.rentPerPersonFrom ?? null;
}

/** The cheapest and most expensive "From" prices, or null until there are two different ones to draw a bar between. */
export function rentScaleOf(buildings: BuildingWithDetails[]): Pick<RentScale, "lowest" | "highest"> | null {
  const rents = buildings.map(lowestRent).filter((rent) => rent !== null);
  const [lowest, highest] = [Math.min(...rents), Math.max(...rents)];
  return rents.length > 0 && lowest < highest ? { lowest, highest } : null;
}

export function buildRentBar(rent: number, scale: RentScale): HTMLElement {
  const { lowest, highest, wantedFrom, wantedTo } = scale;
  /** How far along the bar a price is, from 0 to 100, stopping at the ends. */
  const percent = (price: number) => Math.min(100, Math.max(0, Math.round(((price - lowest) / (highest - lowest)) * 100)));

  const bar = document.createElement("div");
  bar.className = "rent-bar";
  const track = document.createElement("div");
  track.className = "rent-bar__track";
  track.setAttribute("role", "img");
  const words = [`${formatDollars(rent)} per bed. Apartments here start from ${formatDollars(lowest)} to ${formatDollars(highest)}.`];
  const ends = document.createElement("div");
  ends.className = "rent-bar__ends";
  // The bar's label says all of this, so a screen reader needn't hear the small print too.
  ends.setAttribute("aria-hidden", "true");
  const addEnd = (text: string, className = "") => {
    const end = document.createElement("span");
    end.className = className;
    end.textContent = text;
    ends.append(end);
  };

  addEnd(`Lowest ${formatDollars(lowest)}`);
  if (wantedFrom !== null || wantedTo !== null) {
    const wanted = document.createElement("span");
    wanted.className = "rent-bar__wanted";
    const [from, to] = [percent(wantedFrom ?? lowest), percent(wantedTo ?? highest)];
    wanted.style.left = `${from}%`;
    wanted.style.width = `${to - from}%`;
    track.append(wanted);
    addEnd("Your range", "rent-bar__wanted-key");
    words.push(`Your range is ${formatDollars(wantedFrom ?? lowest)} to ${formatDollars(wantedTo ?? highest)}.`);
  }
  addEnd(`Highest ${formatDollars(highest)}`);

  const price = document.createElement("span");
  price.className = "rent-bar__price";
  price.style.left = `${percent(rent)}%`;
  track.append(price);
  track.setAttribute("aria-label", words.join(" "));
  bar.append(track, ends);
  return bar;
}
