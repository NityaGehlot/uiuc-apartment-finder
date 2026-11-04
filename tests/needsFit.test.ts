import { describe, expect, it } from "vitest";
import { type Apartment, MANUAL_SOURCE } from "../src/apartment.ts";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { type ApartmentNeeds, NO_NEEDS } from "../src/apartmentNeeds.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { bestFitId, checkNeeds, type ComparedPlace, describeSetAside, rankByFit, setAsideNeeds } from "../src/needsFit.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";

const needs = (changes: Partial<ApartmentNeeds>): ApartmentNeeds => ({ ...NO_NEEDS, ...changes });

/** A saved building `blocksNorth` × 0.001° north of the Main Quad (about 2 minutes' walk per step). */
function saved(name: string, plans: object[] | null, blocksNorth = 2): ComparedPlace {
  const building: BuildingWithDetails = {
    id: name.toLowerCase(),
    name,
    addressOnly: false,
    address: "",
    latitude: MAIN_QUAD.latitude + blocksNorth * 0.001,
    longitude: MAIN_QUAD.longitude,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    listing: plans === null ? undefined : { landlord: "Green Street Realty", url: "https://example.com", checkedOn: "2026-10-31", floorPlans: cleanFloorPlans(plans) },
  };
  return { apartment: savedBuildingToApartment(building), building };
}

function added(title: string, monthlyRent: number | null, bedrooms: number | null, blocksNorth = 2): ComparedPlace {
  const apartment: Apartment = {
    id: title.toLowerCase(),
    source: MANUAL_SOURCE,
    title,
    address: "",
    latitude: MAIN_QUAD.latitude + blocksNorth * 0.001,
    longitude: MAIN_QUAD.longitude,
    monthlyRent,
    rentIsPerPerson: false,
    bedrooms,
    bathrooms: null,
    squareFeet: null,
    available: "",
    petPolicy: "",
    listingUrl: null,
    photoUrl: null,
  };
  return { apartment };
}

const texts = (place: ComparedPlace, chosen: ApartmentNeeds) => checkNeeds(place, chosen, []).map((check) => `${check.result}: ${check.text}`);

describe("checkNeeds", () => {
  it("checks nothing until something is chosen", () => {
    expect(checkNeeds(saved("A", [{ bedrooms: 2, rentPerBedMin: 900 }]), NO_NEEDS, [])).toEqual([]);
  });

  it("says yes or no for each need, with the apartment's own numbers", () => {
    const place = saved("A", [{ bedrooms: 2, rentPerBedMin: 900 }], 2);
    expect(texts(place, needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2, maxWalkMinutes: 10 }))).toEqual([
      "yes: $900/bed",
      "yes: 2 bed",
      "yes: 4 min walk",
    ]);
    expect(texts(place, needs({ minRentPerBed: 1000, maxRentPerBed: 1200, bedrooms: 4, maxWalkMinutes: 3 }))).toEqual([
      "no: $900/bed (want $1,000 – $1,200)",
      "no: No 4 bed",
      "no: 4 min walk (max 3)",
    ]);
  });

  it("judges the price of the layout with the bedrooms you want, not a different one", () => {
    const place = saved("Mixed", [{ bedrooms: 2, rentPerBedMin: 900 }, { bedrooms: 4, rentPerBedMin: 700 }]);
    expect(texts(place, needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 4 }))).toEqual(["no: $700/bed (want $800 – $1,000)", "yes: 4 bed"]);
  });

  it("marks what it can't tell with a question mark instead of guessing", () => {
    expect(texts(saved("Unknown", null), needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 }))).toEqual([
      "unknown: Price not listed",
      "unknown: Bedrooms not listed",
    ]);
  });

  it("flags a fully leased building while 'Hide fully leased' is on", () => {
    const leased = saved("Leased", [{ bedrooms: 2, rentPerBedMin: 900, available: "Leased" }]);
    expect(texts(leased, needs({ maxWalkMinutes: 10 }))).toEqual(["yes: 4 min walk", "no: Fully leased"]);
    expect(texts(leased, needs({ maxWalkMinutes: 10, hideFullyLeased: false }))).toEqual(["yes: 4 min walk"]);
  });

  it("checks apartments added by hand using the rent per person and bedrooms typed in", () => {
    const place = added("Typed", 1800, 2);
    expect(texts(place, needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 }))).toEqual(["yes: $900/bed", "yes: 2 bed"]);
    expect(texts(added("Bare", null, null), needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 }))).toEqual([
      "unknown: Price not listed",
      "unknown: Bedrooms not listed",
    ]);
  });
});

describe("rankByFit and bestFitId", () => {
  const chosen = needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2, maxWalkMinutes: 10 });
  const twoOfThree = saved("Two of three", [{ bedrooms: 2, rentPerBedMin: 1500 }], 2);
  const allThreeFar = saved("All three, longer walk", [{ bedrooms: 2, rentPerBedMin: 900 }], 4);
  const allThreeNear = saved("All three, shorter walk", [{ bedrooms: 2, rentPerBedMin: 950 }], 1);

  it("puts the apartment that fits the most needs first", () => {
    expect(rankByFit([twoOfThree, allThreeFar, allThreeNear], chosen, []).at(-1)!.apartment.title).toBe("Two of three");
  });

  it("with only a price range chosen, picks the cheapest one in range, even if it's a longer walk", () => {
    const onlyPrice = needs({ minRentPerBed: 800, maxRentPerBed: 1000 });
    const cheaperFar = saved("Cheaper, far", [{ bedrooms: 2, rentPerBedMin: 820 }], 8);
    const pricierNear = saved("Pricier, near", [{ bedrooms: 2, rentPerBedMin: 990 }], 1);
    expect(bestFitId([pricierNear, cheaperFar], onlyPrice, [])).toBe("saved:cheaper, far");
  });

  it("judges price by the layout that's in range, not a cheaper one outside it", () => {
    const onlyPrice = needs({ minRentPerBed: 800, maxRentPerBed: 1000 });
    const hasCheapStudio = saved("Has a $500 studio", [{ bedrooms: 0, rentPerBedMin: 500 }, { bedrooms: 2, rentPerBedMin: 950 }], 1);
    const inRange = saved("In range at $850", [{ bedrooms: 2, rentPerBedMin: 850 }], 1);
    expect(bestFitId([hasCheapStudio, inRange], onlyPrice, [])).toBe("saved:in range at $850");
  });

  it("with only a max walk chosen, picks the shortest walk", () => {
    const onlyWalk = needs({ maxWalkMinutes: 20 });
    const cheapFar = saved("Cheap, far", [{ bedrooms: 2, rentPerBedMin: 600 }], 6);
    const pricyNear = saved("Pricy, near", [{ bedrooms: 2, rentPerBedMin: 1400 }], 1);
    expect(bestFitId([cheapFar, pricyNear], onlyWalk, [])).toBe("saved:pricy, near");
  });

  it("with only bedrooms chosen, picks one with that many bedrooms, then the shorter walk", () => {
    const onlyBeds = needs({ bedrooms: 4 });
    const twoBedNear = saved("2 bed, near", [{ bedrooms: 2, rentPerBedMin: 700 }], 1);
    const fourBedFar = saved("4 bed, far", [{ bedrooms: 4, rentPerBedMin: 900 }], 6);
    const fourBedNear = saved("4 bed, near", [{ bedrooms: 4, rentPerBedMin: 1000 }], 2);
    expect(rankByFit([twoBedNear, fourBedFar, fourBedNear], onlyBeds, []).map((place) => place.apartment.title)).toEqual(["4 bed, near", "4 bed, far", "2 bed, near"]);
  });

  it("with several chosen, counts how many each meets first, and breaks a tie by the cheaper price in range", () => {
    const three = needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2, maxWalkMinutes: 15 });
    const allThreeCheaperFarther = saved("All three, $850, 12 min", [{ bedrooms: 2, rentPerBedMin: 850 }], 5);
    const allThreePricierNearer = saved("All three, $990, 2 min", [{ bedrooms: 2, rentPerBedMin: 990 }], 1);
    const twoNearCheap = saved("Two of three, 2 min", [{ bedrooms: 3, rentPerBedMin: 810 }], 1);
    expect(rankByFit([twoNearCheap, allThreePricierNearer, allThreeCheaperFarther], three, []).map((place) => place.apartment.title)).toEqual([
      "All three, $850, 12 min",
      "All three, $990, 2 min",
      "Two of three, 2 min",
    ]);
  });

  it("with bedrooms and walk chosen (no price), breaks a tie by the shorter walk", () => {
    const bedsAndWalk = needs({ bedrooms: 2, maxWalkMinutes: 15 });
    const far = saved("Cheap, 9 min", [{ bedrooms: 2, rentPerBedMin: 600 }], 4);
    const near = saved("Pricy, 2 min", [{ bedrooms: 2, rentPerBedMin: 1400 }], 1);
    expect(bestFitId([far, near], bedsAndWalk, [])).toBe("saved:pricy, 2 min");
  });

  it("names no best fit when nothing is chosen, or nothing fits any need", () => {
    expect(bestFitId([twoOfThree, allThreeNear], NO_NEEDS, [])).toBeNull();
    expect(bestFitId([saved("Nothing", [{ bedrooms: 4, rentPerBedMin: 2000 }], 20)], chosen, [])).toBeNull();
  });
});

describe("setting aside a filter none of your saved apartments meets", () => {
  it("your case: nobody has 5+ bedrooms, so the cheapest in $1,200–$1,500 is best, judged on any layout", () => {
    const chosen = needs({ minRentPerBed: 1200, maxRentPerBed: 1500, bedrooms: 5 });
    const pricier = saved("$1,450 two-bed", [{ bedrooms: 2, rentPerBedMin: 1450 }], 1);
    const cheaper = saved("$1,250 four-bed", [{ bedrooms: 4, rentPerBedMin: 1250 }], 6);
    const outOfRange = saved("$900 four-bed", [{ bedrooms: 4, rentPerBedMin: 900 }], 1);
    expect(bestFitId([pricier, outOfRange, cheaper], chosen, [])).toBe("saved:$1,250 four-bed");
    expect(setAsideNeeds([pricier, outOfRange, cheaper], chosen, [])).toEqual(["bedrooms"]);
  });

  it("nobody is in the price range, so bedrooms decide, then the shorter walk", () => {
    const chosen = needs({ minRentPerBed: 1500, bedrooms: 2 });
    const twoBedFar = saved("2 bed, far", [{ bedrooms: 2, rentPerBedMin: 900 }], 6);
    const twoBedNear = saved("2 bed, near", [{ bedrooms: 2, rentPerBedMin: 1000 }], 1);
    const fourBed = saved("4 bed", [{ bedrooms: 4, rentPerBedMin: 800 }], 1);
    expect(rankByFit([twoBedFar, fourBed, twoBedNear], chosen, []).map((place) => place.apartment.title)).toEqual(["2 bed, near", "2 bed, far", "4 bed"]);
    expect(setAsideNeeds([twoBedFar, fourBed, twoBedNear], chosen, [])).toEqual(["price"]);
  });

  it("nobody is within the walk, so the cheapest in range is best", () => {
    const chosen = needs({ minRentPerBed: 800, maxRentPerBed: 1000, maxWalkMinutes: 1 });
    const cheaperFar = saved("$820, far", [{ bedrooms: 2, rentPerBedMin: 820 }], 8);
    const pricierNear = saved("$990, nearer", [{ bedrooms: 2, rentPerBedMin: 990 }], 2);
    expect(bestFitId([pricierNear, cheaperFar], chosen, [])).toBe("saved:$820, far");
  });

  it("with all three chosen and one met by nobody, counts the other two and breaks a tie by price", () => {
    const chosen = needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 5, maxWalkMinutes: 10 });
    const bothCheaper = saved("In range and near, $850", [{ bedrooms: 2, rentPerBedMin: 850 }], 4);
    const bothPricier = saved("In range and near, $950", [{ bedrooms: 2, rentPerBedMin: 950 }], 1);
    const onlyNear = saved("Near only", [{ bedrooms: 2, rentPerBedMin: 1400 }], 1);
    expect(rankByFit([onlyNear, bothPricier, bothCheaper], chosen, []).map((place) => place.apartment.title)).toEqual([
      "In range and near, $850",
      "In range and near, $950",
      "Near only",
    ]);
  });

  it("names no best fit when nobody meets any filter", () => {
    const chosen = needs({ minRentPerBed: 1500, bedrooms: 5 });
    const places = [saved("A", [{ bedrooms: 2, rentPerBedMin: 900 }]), saved("B", [{ bedrooms: 3, rentPerBedMin: 1000 }])];
    expect(bestFitId(places, chosen, [])).toBeNull();
    expect(setAsideNeeds(places, chosen, [])).toEqual(["price", "bedrooms"]);
  });

  it("keeps counting a filter that at least one apartment meets", () => {
    const chosen = needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 4 });
    const onlyOneHasFourBeds = saved("Has 4 bed, too pricey", [{ bedrooms: 4, rentPerBedMin: 1400 }], 1);
    const inRange = saved("In range, 2 bed", [{ bedrooms: 2, rentPerBedMin: 900 }], 1);
    const both = saved("4 bed in range", [{ bedrooms: 4, rentPerBedMin: 950 }], 6);
    expect(setAsideNeeds([onlyOneHasFourBeds, inRange, both], chosen, [])).toEqual([]);
    expect(bestFitId([onlyOneHasFourBeds, inRange, both], chosen, [])).toBe("saved:4 bed in range");
  });

  it("never picks a fully leased apartment while 'Hide fully leased' is on, unless every one is leased", () => {
    const chosen = needs({ maxWalkMinutes: 20 });
    const leasedNear = saved("Leased, near", [{ bedrooms: 2, rentPerBedMin: 900, available: "Leased" }], 1);
    const openFar = saved("Open, far", [{ bedrooms: 2, rentPerBedMin: 900 }], 6);
    expect(bestFitId([leasedNear, openFar], chosen, [])).toBe("saved:open, far");
    expect(bestFitId([leasedNear], chosen, [])).toBe("saved:leased, near");
    expect(bestFitId([leasedNear, openFar], { ...chosen, hideFullyLeased: false }, [])).toBe("saved:leased, near");
  });
});

describe("describeSetAside", () => {
  it("says which choices were set aside and why", () => {
    expect(describeSetAside(["bedrooms"], needs({ bedrooms: 5 }))).toBe("None of your saved apartments has 5+ bed, so “Best for you” is based on your other choices.");
    expect(describeSetAside(["price", "walk"], needs({ minRentPerBed: 1500, maxWalkMinutes: 5 }))).toBe(
      "None of your saved apartments is $1,500 and up or within a 5 min walk, so “Best for you” is based on your other choices.",
    );
    expect(describeSetAside([], NO_NEEDS)).toBeNull();
  });
});
