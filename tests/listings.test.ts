import { describe, expect, it } from "vitest";
import { applyListings, type BuildingListing, cleanFloorPlans, formatLayout, formatPerBed, formatSquareFeet, rentPerBedRange } from "../src/listings.ts";
import { plansByBuilding } from "../scripts/listingSources.ts";

describe("cleanFloorPlans", () => {
  it("keeps the floor plans Firecrawl read, sorted by bedrooms", () => {
    const plans = cleanFloorPlans([
        { name: "4 Bedroom", bedrooms: 4, bathrooms: 4, squareFeetMin: 1569, rentPerBedMin: 900, rentPerBedMax: 925, available: "August 2027" },
        { name: "2 Bedroom", bedrooms: 2, bathrooms: 2, squareFeetMin: 1024, squareFeetMax: 1028, rentPerBedMin: 1100, rentPerBedMax: 1137.5 },
      ]);
    expect(plans.map((plan) => plan.name)).toEqual(["2 Bedroom", "4 Bedroom"]);
    expect(plans[1]).toEqual({
      name: "4 Bedroom",
      bedrooms: 4,
      bathrooms: 4,
      squareFeetMin: 1569,
      squareFeetMax: 1569,
      rentPerBedMin: 900,
      rentPerBedMax: 925,
      available: "August 2027",
    });
  });

  it("works out rent per bed from the whole-unit price when that's all the page shows", () => {
    const [plan] = cleanFloorPlans([{ name: "3 Bedroom", bedrooms: 3, rentPerUnitMin: 2850, rentPerUnitMax: 2950 }]);
    expect([plan.rentPerBedMin, plan.rentPerBedMax]).toEqual([950, 983]);
  });

  it("treats a studio's unit price as its per-bed price", () => {
    const [plan] = cleanFloorPlans([{ name: "Studio", bedrooms: 0, rentPerUnitMin: 900 }]);
    expect(plan.rentPerBedMin).toBe(900);
  });

  it("ignores impossible numbers instead of showing them", () => {
    const [plan] = cleanFloorPlans([{ name: "2 Bedroom", bedrooms: 2, rentPerBedMin: 3, squareFeetMin: -5, bathrooms: 40 }]);
    expect(plan).toMatchObject({ rentPerBedMin: null, squareFeetMin: null, bathrooms: null });
  });

  it("drops plans with neither bedrooms nor a price, and survives a missing or broken answer", () => {
    expect(cleanFloorPlans([{ name: "Amenities" }])).toEqual([]);
    expect(cleanFloorPlans(undefined)).toEqual([]);
    expect(cleanFloorPlans("none")).toEqual([]);
  });
});

const listing: BuildingListing = {
  landlord: "Green Street Realty",
  url: "https://www.greenstrealty.com/properties/profile/32-e-green-st",
  checkedOn: "2026-10-24",
  floorPlans: cleanFloorPlans([
      { name: "2 Bedroom", bedrooms: 2, rentPerBedMin: 1100, rentPerBedMax: 1137.5 },
      { name: "4 Bedroom", bedrooms: 4, rentPerBedMin: 900, rentPerBedMax: 925 },
    ]),
};

describe("prices shown in the popup", () => {
  it("finds the cheapest and priciest bed across floor plans", () => {
    expect(rentPerBedRange(listing)).toEqual({ min: 900, max: 1137.5 });
    expect(rentPerBedRange(undefined)).toBeNull();
  });

  it("formats rent per bed and square feet", () => {
    expect(formatPerBed(900, 925)).toBe("$900–$925/bed");
    expect(formatPerBed(900, 900)).toBe("$900/bed");
    expect(formatPerBed(null, null)).toBe("—");
    expect(formatSquareFeet(listing.floorPlans[0])).toBe("—");
  });

  it("starts from the cheapest plan you could still get, skipping leased ones", () => {
    const partlyLeased: BuildingListing = {
      ...listing,
      floorPlans: cleanFloorPlans([
          { name: "2 Bedroom", bedrooms: 2, rentPerBedMin: 707.5, available: "August 2027" },
          { name: "4 Bedroom", bedrooms: 4, rentPerBedMin: 600, rentPerBedMax: 700, available: "Leased" },
        ]),
    };
    expect(rentPerBedRange(partlyLeased)).toEqual({ min: 707.5, max: 707.5 });
  });

  it("attaches listings to the matching buildings only, linking to the listing when a building has no website", () => {
    const buildings = [
      { id: "a", website: null, landlord: null },
      { id: "b", website: null, landlord: null },
      { id: "c", website: "https://example.com/c", landlord: "Someone Else" },
    ];
    const [withListing, without, withOwnSite] = applyListings(buildings, { a: listing, c: listing });
    expect(withListing).toMatchObject({ listing, website: listing.url, landlord: "Green Street Realty" });
    expect(without.listing).toBeUndefined();
    expect(withOwnSite).toMatchObject({ website: "https://example.com/c", landlord: "Someone Else" });
  });
});

describe("a page listing many buildings", () => {
  const onMap = (name: string, address: string) => ({ id: name, name, addressOnly: false, address, latitude: 40.1, longitude: -88.2, website: null, landlord: null, floors: null });
  const sixth = onMap("Campus Center", "601 South Sixth Street, Champaign");
  const chalmers = onMap("105 E Chalmers St", "105 East Chalmers Street, Champaign");

  it("groups plans under the building at each address, skipping buildings not on the map", () => {
    const groups = plansByBuilding(
      [
          { name: "3 Bedroom", building: "601 S. Sixth - Campus Center", bedrooms: 3 },
          { name: "2 Bedroom", building: "601 S. Sixth - Campus Center", bedrooms: 2 },
          { name: "Studio", building: "105 E. Chalmers", bedrooms: 0 },
          { name: "1 Bedroom", building: "999 W. Nowhere", bedrooms: 1 },
          { name: "No address", bedrooms: 1 },
      ],
      [sixth, chalmers],
    );
    expect(groups.map(([building, plans]) => [building.name, plans.length])).toEqual([["Campus Center", 2], ["105 E Chalmers St", 1]]);
  });

  it("finds nothing on a page with no plans", () => {
    expect(plansByBuilding([], [sixth])).toEqual([]);
  });
});

describe("a layout with shared bedrooms", () => {
  it("says so, since its price is for half a room", () => {
    const [privateRooms, shared] = cleanFloorPlans([
      { name: "B1 Private", bedrooms: 2, bathrooms: 1, rentPerBedMin: 2630 },
      { name: "B1 Shared", bedrooms: 2, bathrooms: 1, rentPerBedMin: 1315 },
    ]);
    expect(formatLayout(privateRooms)).toBe("2 bed · 1 bath");
    expect(formatLayout(shared)).toBe("2 bed · 1 bath · shared bedroom");
  });
});
