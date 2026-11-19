// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { type Apartment, MANUAL_SOURCE } from "../src/apartment.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { buildTrueCost, cleanAdjustments, type CostAdjustments, NO_ADJUSTMENTS, trueCostOfApartment, trueCostOfPlans, utilityEstimates } from "../src/trueCost.ts";

const amounts = (bedrooms: number | null) => utilityEstimates(bedrooms).map((item) => [item.label, item.amount]);

describe("utilityEstimates", () => {
  it("adds typical Champaign utilities, with the apartment's bills split among its bedrooms", () => {
    expect(amounts(1)).toEqual([
      ["Electric", 60],
      ["Gas (heat)", 40],
      ["Internet", 35],
      ["Water & trash", 20],
    ]);
    expect(amounts(4)).toEqual([
      ["Electric", 15],
      ["Gas (heat)", 10],
      ["Internet", 9],
      ["Water & trash", 20],
    ]);
  });

  it("counts a studio as one person", () => {
    expect(amounts(0)).toEqual(amounts(1));
  });
});

describe("trueCostOfPlans", () => {
  const plans = cleanFloorPlans([
    { bedrooms: 0, rentPerBedMin: 1000 },
    { bedrooms: 4, rentPerBedMin: 1085 },
    { bedrooms: null, rentPerBedMin: 500 },
  ]);

  it("is the lowest rent plus that plan's share of utilities, so a studio's utilities count against it", () => {
    const cost = trueCostOfPlans(plans)!;
    expect(cost.rent).toBe(1085);
    expect(cost.bedrooms).toBe(4);
    expect(cost.total).toBe(1085 + 54);
  });

  it("is nothing when no plan has both a rent and a bedroom count", () => {
    expect(trueCostOfPlans(cleanFloorPlans([{ bedrooms: null, rentPerBedMin: 900 }]))).toBeNull();
    expect(trueCostOfPlans([])).toBeNull();
  });
});

describe("trueCostOfApartment", () => {
  const added = (monthlyRent: number | null, bedrooms: number | null, rentIsPerPerson = false): Apartment => ({
    id: "a",
    source: MANUAL_SOURCE,
    title: "2BR at 309 Green",
    address: "",
    latitude: MAIN_QUAD.latitude,
    longitude: MAIN_QUAD.longitude,
    monthlyRent,
    rentIsPerPerson,
    bedrooms,
    bathrooms: null,
    squareFeet: null,
    available: "",
    petPolicy: "",
    listingUrl: null,
    photoUrl: null,
  });

  it("splits a whole unit's rent and bills per person", () => {
    expect(trueCostOfApartment(added(2000, 2))!.total).toBe(1000 + 30 + 20 + 18 + 20);
  });

  it("is nothing without a rent or a bedroom count, rather than a guess", () => {
    expect(trueCostOfApartment(added(null, 2))).toBeNull();
    expect(trueCostOfApartment(added(900, null, true))).toBeNull();
  });
});

describe("buildTrueCost", () => {
  it("shows the monthly total, and its breakdown when opened", () => {
    const element = buildTrueCost(trueCostOfPlans(cleanFloorPlans([{ bedrooms: 4, rentPerBedMin: 1085 }]))!, "From about");
    expect(element.querySelector("summary")!.textContent).toBe("From about $1,139/month with utilities");
    expect([...element.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "Rent $1,085",
      "Electric $15",
      "Gas (heat) $10",
      "Internet $9",
      "Water & trash $20",
    ]);
    expect(element.querySelector(".true-cost__note")!.textContent).toBe("Utilities are typical Champaign costs, split 4 ways.");
  });

  it("says a studio's bills aren't split", () => {
    const element = buildTrueCost(trueCostOfPlans(cleanFloorPlans([{ bedrooms: 0, rentPerBedMin: 1000 }]))!, "About");
    expect(element.querySelector("summary")!.textContent).toBe("About $1,155/month with utilities");
    expect(element.querySelector(".true-cost__note")!.textContent).toBe("Utilities are typical Champaign costs for one person.");
  });
});

describe("your own costs for an apartment", () => {
  const fourBed = cleanFloorPlans([{ bedrooms: 4, rentPerBedMin: 1085 }]);
  const yours = (changes: Partial<CostAdjustments>): CostAdjustments => ({ ...NO_ADJUSTMENTS, ...changes });
  const lines = (adjustments: CostAdjustments) => [...buildTrueCost(trueCostOfPlans(fourBed, adjustments)!, "From about").querySelectorAll("li")].map((item) => item.textContent);

  it("takes out a utility included in rent, and adds parking", () => {
    const cost = trueCostOfPlans(fourBed, yours({ included: ["internet"], parking: 60 }))!;
    expect(cost.total).toBe(1139 - 9 + 60);
    expect(cost.adjusted).toBe(true);
    expect(lines(yours({ included: ["internet"], parking: 60 }))).toEqual([
      "Rent $1,085",
      "Electric $15",
      "Gas (heat) $10",
      "Internet: included in rent",
      "Water & trash $20",
      "Parking $60",
    ]);
  });

  it("uses your amount for a utility, and spreads one-time fees over the lease", () => {
    const adjustments = yours({ amounts: { electric: 40 }, monthlyFees: 15, oneTimeFees: 300, leaseMonths: 12 });
    expect(trueCostOfPlans(fourBed, adjustments)!.total).toBe(1085 + 40 + 10 + 9 + 20 + 15 + 25);
    expect(lines(adjustments)).toEqual([
      "Rent $1,085",
      "Electric $40 (yours)",
      "Gas (heat) $10",
      "Internet $9",
      "Water & trash $20",
      "Other monthly fees $15",
      "One-time fees $25 ($300 over 12 months)",
    ]);
  });

  it("says when the total includes your costs", () => {
    const element = buildTrueCost(trueCostOfPlans(fourBed, yours({ parking: 60 }))!, "From about");
    expect(element.querySelector("summary")!.textContent).toBe("From about $1,199/month with your costs");
    expect(trueCostOfPlans(fourBed, NO_ADJUSTMENTS)!.adjusted).toBe(false);
  });

  it("keeps only sensible numbers read back from the database", () => {
    expect(cleanAdjustments({ included: ["internet", "pool"], amounts: { electric: -5, gas: 50 }, parking: 60, monthlyFees: "x", oneTimeFees: 99999, leaseMonths: 0 })).toEqual({
      included: ["internet"],
      amounts: { gas: 50 },
      parking: 60,
      monthlyFees: 0,
      oneTimeFees: 0,
      leaseMonths: 12,
    });
    expect(cleanAdjustments(undefined)).toEqual(NO_ADJUSTMENTS);
  });
});
