// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanUtilities, findUtilities, type LandlordUtilities, landlordUtilities } from "../src/landlordUtilities.ts";
import { applyListings, cleanFloorPlans } from "../src/listings.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";
import { type CostAdjustments, NO_ADJUSTMENTS } from "../src/trueCost.ts";

const GREEN_STREET = `
- Tenant pays Electric/Gas and Water
- A Utility Fee of $45 per bed will be assessed for Internet, Trash, Recycling and UC Sanitary
- Lease Dates: 8/18/27-7/31/28 (Payments are based on a 12 installment lease)`;

const greenStreet: LandlordUtilities = {
  included: [],
  youPay: ["electric", "gas", "water"],
  fee: { amount: 45, covers: ["internet"], description: "Internet, Trash, Recycling and UC Sanitary" },
};

function building(utilities?: LandlordUtilities, details: BuildingWithDetails["details"] = {}): BuildingWithDetails {
  return {
    id: "a",
    name: "205 E Healey St",
    addressOnly: false,
    address: "",
    ...MAIN_QUAD,
    website: null,
    landlord: null,
    floors: null,
    details,
    listing: { landlord: "Test", url: "https://example.com", checkedOn: "2026-12-30", floorPlans: cleanFloorPlans([{ bedrooms: 2, rentPerBedMin: 800 }]), ...(utilities ? { utilities } : {}) },
  };
}

const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };
const cost = (from: BuildingWithDetails, own?: CostAdjustments) => {
  const box = buildBuildingDetails(from, { ...actions, ...(own ? { costsFor: () => own } : {}) }).querySelector(".true-cost")!;
  return {
    summary: box.querySelector("summary")!.textContent,
    items: [...box.querySelectorAll("li")].map((item) => item.textContent),
    note: box.querySelector(".true-cost__note")!.textContent,
  };
};

describe("findUtilities", () => {
  it("reads what the tenant pays and the landlord's utility fee", () => {
    expect(findUtilities(GREEN_STREET)).toEqual(greenStreet);
  });

  it("reads what the price includes", () => {
    expect(findUtilities("Price Includes High Speed Fiber Optic Internet & Trash Service")).toEqual({ included: ["internet"], youPay: [], fee: null });
  });

  it("is nothing when the page doesn't say, rather than a guess", () => {
    expect(findUtilities("- On-Site Laundry\n- Washing machine and water view\n[Utilities](https://example.com)")).toBeNull();
    expect(findUtilities("A Utility Fee of $90000 per bed will be assessed for Internet")).toBeNull();
  });
});

describe("cleanUtilities", () => {
  it("keeps only what makes sense from the data file", () => {
    expect(cleanUtilities(greenStreet)).toEqual(greenStreet);
    expect(cleanUtilities({ included: ["internet", "pool"], youPay: "water", fee: { amount: -5 } })).toEqual({ included: ["internet"], youPay: [], fee: null });
    expect(cleanUtilities(undefined)).toBeNull();
    expect(cleanUtilities({ included: [], youPay: [] })).toBeNull();
  });

  it("is used when listings are attached to buildings", () => {
    const { listing, ...rest } = building(greenStreet);
    expect(applyListings([rest], { a: listing! })[0].listing!.utilities).toEqual(greenStreet);
    expect(applyListings([rest], { a: { ...listing!, utilities: { junk: true } as never } })[0].listing).not.toHaveProperty("utilities");
  });
});

describe("landlordUtilities", () => {
  it("lets facts typed in by hand replace the page's", () => {
    expect(landlordUtilities(building(greenStreet, { utilitiesIncluded: ["water"], utilitiesYouPay: ["electric"] }))).toEqual({ included: ["water"], youPay: ["electric"], fee: greenStreet.fee });
    expect(landlordUtilities(building())).toEqual({ included: [], youPay: [], fee: null });
  });
});

describe("the monthly cost with a landlord's utility fee", () => {
  it("adds the fee in place of the estimates it covers", () => {
    // $800 + electric $30 + gas $20 + water $20 + the $45 fee, and no $18 internet estimate.
    expect(cost(building(greenStreet))).toEqual({
      summary: "From about $915/month with utilities",
      items: ["Rent $800", "Electric $30", "Gas (heat) $20", "Internet: in the utility fee", "Water $20", "Landlord's utility fee $45 (Internet, Trash, Recycling and UC Sanitary)"],
      note: "The landlord's site says you pay for electric, gas and water. Amounts are typical Champaign costs, split 2 ways.",
    });
    expect(savedBuildingToApartment(building(greenStreet)).trueCost?.total).toBe(915);
  });

  it("still charges the fee once someone sets their own costs", () => {
    expect(cost(building(greenStreet), { ...NO_ADJUSTMENTS, included: ["internet"], amounts: { electric: 50 } }).summary).toBe("From about $935/month with your costs");
  });

  it("says when we don't know who pays, without claiming the landlord's site doesn't say", () => {
    expect(cost(building())).toMatchObject({
      summary: "From about $888/month with utilities",
      note: "We don't know which utilities you pay here, so ask the landlord. Amounts are typical Champaign costs, split 2 ways.",
    });
  });
});
