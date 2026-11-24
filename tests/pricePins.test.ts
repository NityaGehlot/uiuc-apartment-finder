// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { buildBuildingPin } from "../src/mapView.ts";

function building(overrides: Partial<BuildingWithDetails> = {}): BuildingWithDetails {
  return {
    id: "hub|example",
    name: "Hub",
    addressOnly: false,
    address: "",
    latitude: 40.11,
    longitude: -88.23,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    ...overrides,
  };
}

const withPlans = (prices: number[]) =>
  building({
    listing: {
      landlord: "Example",
      url: "https://example.com",
      checkedOn: "2026-11-01",
      floorPlans: cleanFloorPlans(prices.map((price, index) => ({ name: `Plan ${index}`, bedrooms: 2, rentPerBedMin: price, available: "August 2027" }))),
    },
  });

describe("prices on the map's pins", () => {
  it("carries the lowest rent per bed, shown when the map is zoomed in", () => {
    const pin = buildBuildingPin(withPlans([1015, 550, 975]));
    expect(pin.classList.contains("apartment-pin--priced")).toBe(true);
    expect(pin.querySelector(".apartment-pin__price")!.textContent).toBe("$550");
    // The full name and price stay in the pin's label for screen readers.
    expect(pin.getAttribute("aria-label")).toContain("Hub");
  });

  it("uses a hand-entered price when there are no floor plans, and stays a dot with no price at all", () => {
    expect(buildBuildingPin(building({ details: { rentPerPersonFrom: 899 } })).querySelector(".apartment-pin__price")!.textContent).toBe("$899");
    const noPrice = buildBuildingPin(building());
    expect(noPrice.classList.contains("apartment-pin--priced")).toBe(false);
    expect(noPrice.querySelector(".apartment-pin__price")).toBeNull();
  });

  it("turns priced dots into pills only once the map is zoomed in", () => {
    const css = readFileSync("src/style.css", "utf8");
    expect(css).toMatch(/\.show-prices \.apartment-pin--priced\s*\{/);
    expect(readFileSync("src/openFreeMap.ts", "utf8")).toMatch(/"show-prices"/);
  });
});
