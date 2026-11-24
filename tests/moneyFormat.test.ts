// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { type BuildingWithDetails, formatRentRange } from "../src/apartmentBuilding.ts";
import { NO_NEEDS, priceRangeLabel } from "../src/apartmentNeeds.ts";
import { formatMoney } from "../src/format.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { buildBuildingPin } from "../src/mapView.ts";
import { dollars } from "../src/trueCost.ts";

describe("money", () => {
  it("shows whole dollars without cents, and any cents always as two decimal places", () => {
    expect(formatMoney(1025)).toBe("$1,025");
    expect(formatMoney(707.5)).toBe("$707.50");
    expect(formatMoney(1137.25)).toBe("$1,137.25");
  });

  it("uses that everywhere a price is written out", () => {
    expect(formatRentRange({ rentPerPersonFrom: 707.5 })).toBe("From $707.50 per person");
    expect(priceRangeLabel({ ...NO_NEEDS, minRentPerBed: 762.5, maxRentPerBed: 1000 })).toBe("$762.50 – $1,000");
    expect(dollars(1113.5)).toBe("$1,113.50");
  });
});

it("puts the same price on a map pin as Compare shows: whole dollars", () => {
  // 1007 S Locust St's cheapest plan is $707.50 a bed; Compare shows $708.
  const building: BuildingWithDetails = {
    id: "1007 s locust st|example",
    name: "1007 S Locust St",
    addressOnly: false,
    address: "",
    latitude: 40.1,
    longitude: -88.24,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    listing: {
      landlord: "Green Street Realty",
      url: "https://example.com",
      checkedOn: "2026-11-24",
      floorPlans: cleanFloorPlans([{ name: "2 Bedroom", bedrooms: 2, rentPerBedMin: 707.5, available: "August 2027" }]),
    },
  };
  expect(buildBuildingPin(building).querySelector(".apartment-pin__price")!.textContent).toBe("$708");
});
