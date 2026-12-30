// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { buildRentBar, type RentScale, rentScaleOf } from "../src/rentBar.ts";

function building(rents: number[] | null, details = {}): BuildingWithDetails {
  return {
    id: String(rents),
    name: "Test Place",
    addressOnly: false,
    address: "",
    ...MAIN_QUAD,
    website: null,
    landlord: null,
    floors: null,
    details,
    ...(rents
      ? { listing: { landlord: "Test", url: "https://example.com", checkedOn: "2026-12-30", floorPlans: cleanFloorPlans(rents.map((rentPerBedMin) => ({ bedrooms: 2, rentPerBedMin }))) } }
      : {}),
  };
}

const scale: RentScale = { lowest: 500, highest: 1500, wantedFrom: null, wantedTo: null };

describe("rentScaleOf", () => {
  it("runs from the cheapest apartment's lowest price to the most expensive one's", () => {
    expect(rentScaleOf([building([900, 2000]), building([500]), building(null, { rentPerPersonFrom: 1500 }), building(null)])).toEqual({ lowest: 500, highest: 1500 });
  });

  it("is nothing until two apartments have different prices", () => {
    expect(rentScaleOf([])).toBeNull();
    expect(rentScaleOf([building([900]), building([900])])).toBeNull();
  });
});

describe("the rent bar", () => {
  it("puts the price where it falls between the cheapest and the most expensive", () => {
    const bar = buildRentBar(750, scale);
    expect(bar.querySelector<HTMLElement>(".rent-bar__price")!.style.left).toBe("25%");
    expect([...bar.querySelectorAll(".rent-bar__ends span")].map((end) => end.textContent)).toEqual(["Lowest $500", "Highest $1,500"]);
    expect(bar.querySelector(".rent-bar__track")!.getAttribute("aria-label")).toBe("$750 per bed. Apartments here start from $500 to $1,500.");
    expect(bar.querySelector(".rent-bar__wanted")).toBeNull();
  });

  it("keeps a price off the scale at its end", () => {
    expect(buildRentBar(1900, scale).querySelector<HTMLElement>(".rent-bar__price")!.style.left).toBe("100%");
    expect(buildRentBar(100, scale).querySelector<HTMLElement>(".rent-bar__price")!.style.left).toBe("0%");
  });

  it("marks the price range someone picked, open at either end", () => {
    const wanted = (from: number | null, to: number | null) => buildRentBar(750, { ...scale, wantedFrom: from, wantedTo: to });
    const range = wanted(700, 800).querySelector<HTMLElement>(".rent-bar__wanted")!;
    expect([range.style.left, range.style.width]).toEqual(["20%", "10%"]);
    expect(wanted(700, 800).textContent).toContain("Your range");
    expect(wanted(700, 800).querySelector(".rent-bar__track")!.getAttribute("aria-label")).toMatch(/Your range is \$700 to \$800\.$/);
    expect(wanted(null, 600).querySelector<HTMLElement>(".rent-bar__wanted")!.style.width).toBe("10%");
    expect(wanted(1400, null).querySelector<HTMLElement>(".rent-bar__wanted")!.style.width).toBe("10%");
  });
});

describe("the rent bar in an apartment's panel", () => {
  const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {}, rentScale: () => scale };

  it("sits under the price in the navy band", () => {
    const hero = buildBuildingDetails(building([750]), actions).querySelector(".apartment-details__hero")!;
    expect(hero.lastElementChild!.className).toBe("rent-bar");
  });

  it("isn't there without a price, or before the other apartments load", () => {
    expect(buildBuildingDetails(building(null), actions).querySelector(".rent-bar")).toBeNull();
    expect(buildBuildingDetails(building([750]), { ...actions, rentScale: () => null }).querySelector(".rent-bar")).toBeNull();
  });
});
