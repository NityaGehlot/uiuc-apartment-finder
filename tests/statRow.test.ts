// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import type { CampusClass } from "../src/myClasses.ts";
import { forgetWalkTimes, rememberWalks } from "../src/walkTimes.ts";

const siebel = { latitude: 40.1138, longitude: -88.2249 };
const cs124: CampusClass = { id: "a", name: "CS 124", buildingName: "Siebel Center for Computer Science", ...siebel, addedAt: 1 };

function building(overrides: Partial<BuildingWithDetails> = {}): BuildingWithDetails {
  return {
    id: "krannert view 3",
    name: "Krannert View 3",
    addressOnly: false,
    address: "1108 West Nevada Street, Urbana",
    latitude: 40.1045,
    longitude: -88.2205,
    website: null,
    landlord: "JSM Living",
    floors: null,
    details: {},
    ...overrides,
  };
}

const withPlans = building({
  listing: {
    landlord: "JSM Living",
    url: "https://example.com",
    checkedOn: "2026-11-22",
    floorPlans: cleanFloorPlans([
      { name: "Studio", bedrooms: 0, rentPerBedMin: 975, available: "August 2027" },
      { name: "1 Bedroom", bedrooms: 1, rentPerBedMin: 1015, available: "August 2027" },
      { name: "2 Bedroom", bedrooms: 2, rentPerBedMin: 550, available: "Leased" },
    ]),
  },
});

const actions = (classes: CampusClass[] = []) => ({ isSaved: () => false, onToggleSave: async () => false, myClasses: () => classes, nearbyPlaces: () => [], markPlaces: () => {} });

/** Each stat as "value label", in order. */
const stats = (panel: HTMLElement) =>
  [...panel.querySelectorAll(".stat-row .stat")].map((stat) => `${stat.querySelector("dd")!.textContent} ${stat.querySelector("dt")!.textContent}`);

beforeEach(() => forgetWalkTimes());

describe("the stat row under an apartment's name", () => {
  it("shows its key numbers as big numbers with small labels, not sentences", () => {
    rememberWalks([{ from: withPlans, to: MAIN_QUAD, meters: 560 }]);
    const panel = buildBuildingDetails(withPlans, actions());
    // Rent is the cheapest layout still open (the leased $550 one doesn't count).
    expect(stats(panel)).toEqual(["$975 per bed", "Studio–2 beds", "7 min to the Quad", "2 of 3 layouts open"]);
    // It sits right under the navy name band.
    expect(panel.querySelector(".apartment-details__hero")!.nextElementSibling!.className).toBe("stat-row");
  });

  it("measures to the person's classes once they've added some, marking estimates", () => {
    const estimated = stats(buildBuildingDetails(withPlans, actions([cs124])))[2];
    expect(estimated).toMatch(/^≈ \d+ min to your classes$/);
    rememberWalks([{ from: withPlans, to: siebel, meters: 1600 }]);
    expect(stats(buildBuildingDetails(withPlans, actions([cs124])))[2]).toBe("20 min to your classes");
  });

  it("shows only what's known: a hand-entered price and the walk, with no floor plans", () => {
    rememberWalks([{ from: withPlans, to: MAIN_QUAD, meters: 560 }]);
    expect(stats(buildBuildingDetails(building({ details: { rentPerPersonFrom: 899 } }), actions()))).toEqual(["$899 per bed", "7 min to the Quad"]);
  });

  it("no longer repeats the walk as a sentence below", () => {
    const panel = buildBuildingDetails(withPlans, actions([cs124]));
    expect(panel.querySelector(".building-details__walks")).toBeNull();
    expect(panel.querySelector(".building-details__facts")!.textContent).not.toMatch(/walk to/);
    expect(buildBuildingDetails(withPlans, actions()).querySelector(".building-details__facts")!.textContent).not.toMatch(/walk to the Main Quad/);
  });
});
