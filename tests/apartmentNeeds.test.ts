import { describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { type ApartmentNeeds, describeMatchCount, findMatches, fitOf, hasNeeds, NO_NEEDS, parseNeeds } from "../src/apartmentNeeds.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import type { CampusClass } from "../src/myClasses.ts";

/** A building about `blocksNorth` × 0.001° north of the Main Quad (roughly 1–2 minutes' walk per step). */
function building(name: string, plans: object[] | null, blocksNorth = 2, rentPerPersonFrom?: number): BuildingWithDetails {
  return {
    id: name.toLowerCase(),
    name,
    addressOnly: false,
    address: "",
    latitude: MAIN_QUAD.latitude + blocksNorth * 0.001,
    longitude: MAIN_QUAD.longitude,
    website: null,
    landlord: null,
    floors: null,
    details: rentPerPersonFrom === undefined ? {} : { rentPerPersonFrom },
    listing: plans === null ? undefined : { landlord: "Green Street Realty", url: "https://example.com", checkedOn: "2026-10-31", floorPlans: cleanFloorPlans(plans) },
  };
}

const twoBedAt900 = { bedrooms: 2, rentPerBedMin: 900, available: "August 2027" };
const fourBedAt700 = { bedrooms: 4, rentPerBedMin: 700, available: "August 2027" };
const needs = (changes: Partial<ApartmentNeeds>): ApartmentNeeds => ({ ...NO_NEEDS, ...changes });

describe("hasNeeds", () => {
  it("is false until a budget, bedroom count, or walk is chosen", () => {
    expect(hasNeeds(NO_NEEDS)).toBe(false);
    expect(hasNeeds(needs({ hideFullyLeased: false }))).toBe(false);
    expect(hasNeeds(needs({ maxRentPerBed: 1000 }))).toBe(true);
    expect(hasNeeds(needs({ minRentPerBed: 1500 }))).toBe(true);
    expect(hasNeeds(needs({ bedrooms: 2 }))).toBe(true);
    expect(hasNeeds(needs({ maxWalkMinutes: 10 }))).toBe(true);
  });
});

describe("fitOf", () => {
  it("matches a building with a layout in the chosen price range", () => {
    expect(fitOf(building("A", [twoBedAt900]), needs({ minRentPerBed: 800, maxRentPerBed: 1000 }), [])).toBe("match");
    expect(fitOf(building("A", [twoBedAt900]), needs({ minRentPerBed: 600, maxRentPerBed: 800 }), [])).toBe("miss");
    expect(fitOf(building("A", [twoBedAt900]), needs({ minRentPerBed: 1000, maxRentPerBed: 1200 }), [])).toBe("miss");
  });

  it("counts a layout whose price range overlaps the chosen one, and treats the top of a range as the next range's start", () => {
    const spread = building("Spread", [{ bedrooms: 2, rentPerBedMin: 780, rentPerBedMax: 850 }]);
    expect(fitOf(spread, needs({ minRentPerBed: 800, maxRentPerBed: 1000 }), [])).toBe("match");
    expect(fitOf(spread, needs({ minRentPerBed: 600, maxRentPerBed: 800 }), [])).toBe("match");
    expect(fitOf(building("At 800", [{ bedrooms: 2, rentPerBedMin: 800 }]), needs({ minRentPerBed: 600, maxRentPerBed: 800 }), [])).toBe("miss");
  });

  it("treats the top range as open-ended", () => {
    expect(fitOf(building("Luxury", [{ bedrooms: 1, rentPerBedMin: 2100 }]), needs({ minRentPerBed: 1500 }), [])).toBe("match");
  });

  it("needs one layout that has both the bedrooms and the price, not each from a different layout", () => {
    const mixed = building("Mixed", [twoBedAt900, fourBedAt700]);
    expect(fitOf(mixed, needs({ bedrooms: 4, maxRentPerBed: 800 }), [])).toBe("match");
    expect(fitOf(mixed, needs({ bedrooms: 2, maxRentPerBed: 800 }), [])).toBe("miss");
  });

  it("treats 5 bedrooms as five or more", () => {
    expect(fitOf(building("Big", [{ bedrooms: 6, rentPerBedMin: 650 }]), needs({ bedrooms: 5 }), [])).toBe("match");
  });

  it("calls a building with no price info 'no price' instead of guessing", () => {
    expect(fitOf(building("Unknown", null), needs({ maxRentPerBed: 1000 }), [])).toBe("noPrice");
    expect(fitOf(building("Unknown", null), needs({ bedrooms: 2 }), [])).toBe("noPrice");
  });

  it("uses a hand-entered price when the landlord's floor plans aren't known", () => {
    expect(fitOf(building("Typed", null, 2, 800), needs({ minRentPerBed: 600, maxRentPerBed: 900 }), [])).toBe("match");
    expect(fitOf(building("Typed", null, 2, 800), needs({ minRentPerBed: 900 }), [])).toBe("miss");
  });

  it("leaves out buildings too far to walk, even with no price info", () => {
    expect(fitOf(building("Far", null, 20), needs({ maxWalkMinutes: 10, maxRentPerBed: 1000 }), [])).toBe("miss");
    expect(fitOf(building("Near", [twoBedAt900], 2), needs({ maxWalkMinutes: 10 }), [])).toBe("match");
  });

  it("measures the walk to your classes on average when you choose that", () => {
    const farClass: CampusClass = { id: "c", name: "CS 124", buildingName: "Far Hall", latitude: MAIN_QUAD.latitude + 0.03, longitude: MAIN_QUAD.longitude, addedAt: 1 };
    const nearQuad = building("Near Quad", [twoBedAt900], 2);
    expect(fitOf(nearQuad, needs({ maxWalkMinutes: 10, walkTo: "quad" }), [farClass])).toBe("match");
    expect(fitOf(nearQuad, needs({ maxWalkMinutes: 10, walkTo: "classes" }), [farClass])).toBe("miss");
  });

  it("leaves out fully leased buildings, and leased layouts, unless asked not to", () => {
    const leased = building("Leased", [{ ...twoBedAt900, available: "Leased" }]);
    expect(fitOf(leased, needs({ maxRentPerBed: 1000 }), [])).toBe("miss");
    expect(fitOf(leased, needs({ maxRentPerBed: 1000, hideFullyLeased: false }), [])).toBe("match");
    const partly = building("Partly", [{ ...fourBedAt700, available: "Leased" }, twoBedAt900]);
    expect(fitOf(partly, needs({ bedrooms: 4 }), [])).toBe("miss");
  });
});

describe("findMatches", () => {
  it("lists matches closest walk first, and counts buildings with no price info", () => {
    const buildings = [building("Far", [twoBedAt900], 6), building("Close", [twoBedAt900], 1), building("Pricey", [{ bedrooms: 2, rentPerBedMin: 1500 }], 1), building("Unknown", null, 1)];
    const result = findMatches(buildings, needs({ maxRentPerBed: 1000 }), []);
    expect(result.matches.map((match) => match.building.name)).toEqual(["Close", "Far"]);
    expect(result.matches[0].rentPerBed).toEqual({ min: 900, max: 900 });
    expect(result.noPriceCount).toBe(1);
    expect(result.fits.get("pricey")).toBe("miss");
    expect(result.fits.get("unknown")).toBe("noPrice");
  });
});

describe("the price shown for a match", () => {
  it("is the whole price of the cheapest layout that fits, so a $725–$800 layout in $800–$1,000 makes sense", () => {
    const result = findMatches([building("903 S Fourth", [{ bedrooms: 2, rentPerBedMin: 725, rentPerBedMax: 800 }])], needs({ minRentPerBed: 800, maxRentPerBed: 1000 }), []);
    expect(result.matches[0].rentPerBed).toEqual({ min: 725, max: 800 });
  });
});

describe("describeMatchCount", () => {
  it("says how many match, and that the ones with no info are hidden but can be shown", () => {
    expect(describeMatchCount(38, 308)).toBe("38 apartments match · 308 with no price or bedroom info are hidden (show them in the key below the map)");
    expect(describeMatchCount(1, 0)).toBe("1 apartment matches");
    expect(describeMatchCount(0, 0)).toBe("No apartments match. Try a different price range or a longer walk.");
  });
});

describe("parseNeeds", () => {
  it("restores saved answers, ignoring anything out of range", () => {
    expect(parseNeeds(JSON.stringify({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2, maxWalkMinutes: 15, walkTo: "classes", hideFullyLeased: false }))).toEqual({
      minRentPerBed: 800,
      maxRentPerBed: 1000,
      bedrooms: 2,
      maxWalkMinutes: 15,
      walkTo: "classes",
      hideFullyLeased: false,
    });
    expect(parseNeeds(JSON.stringify({ maxRentPerBed: -5, bedrooms: 40, walkTo: "moon" }))).toEqual(NO_NEEDS);
    expect(parseNeeds("not json")).toEqual(NO_NEEDS);
  });
});
