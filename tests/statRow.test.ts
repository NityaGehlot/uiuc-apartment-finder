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
    // The price is in the name band (the leased $550 one doesn't count), so it isn't repeated here.
    expect(panel.querySelector(".apartment-details__hero")!.textContent).toContain("From $975/bed");
    expect(stats(panel)).toEqual(["7 min to the Quad", "Studio–2 beds", "2 of 3 layouts open"]);
    // It sits right under the navy name band.
    expect(panel.querySelector(".apartment-details__hero")!.nextElementSibling!.className).toBe("stat-row");
  });

  it("measures to the person's classes once they've added some, marking estimates", () => {
    const estimated = stats(buildBuildingDetails(withPlans, actions([cs124])))[0];
    expect(estimated).toMatch(/^≈ \d+ min to your classes$/);
    rememberWalks([{ from: withPlans, to: siebel, meters: 1600 }]);
    expect(stats(buildBuildingDetails(withPlans, actions([cs124])))[0]).toBe("20 min to your classes");
  });

  it("shows only the walk when there are no floor plans", () => {
    rememberWalks([{ from: withPlans, to: MAIN_QUAD, meters: 560 }]);
    expect(stats(buildBuildingDetails(building({ details: { rentPerPersonFrom: 899 } }), actions()))).toEqual(["7 min to the Quad"]);
  });

  it("no longer repeats the walk as a sentence below", () => {
    const panel = buildBuildingDetails(withPlans, actions([cs124]));
    expect(panel.querySelector(".building-details__walks")).toBeNull();
    expect(panel.querySelector(".building-details__facts")!.textContent).not.toMatch(/walk to/);
    expect(buildBuildingDetails(withPlans, actions()).querySelector(".building-details__facts")!.textContent).not.toMatch(/walk to the Main Quad/);
  });

  it("counts layouts without calling them open when the landlord's page doesn't say", () => {
    const silent = building({ listing: { ...withPlans.listing!, floorPlans: withPlans.listing!.floorPlans.map((plan) => ({ ...plan, available: null })) } });
    expect(stats(buildBuildingDetails(silent, actions()))).toContain("3 layouts");
  });

  it("says bed, not beds, for one", () => {
    const oneBed = building({ listing: { ...withPlans.listing!, floorPlans: withPlans.listing!.floorPlans.slice(1, 2) } });
    expect(stats(buildBuildingDetails(oneBed, actions()))).toContain("1 bed");
  });

  it("draws the walk as a bar, full at 30 minutes", () => {
    rememberWalks([{ from: withPlans, to: MAIN_QUAD, meters: 1200 }]);
    const fills = (panel: HTMLElement) => [...panel.querySelectorAll<HTMLElement>(".walk-bar__fill")].map((fill) => fill.style.width);
    expect(fills(buildBuildingDetails(withPlans, actions()))).toEqual(["50%"]);
    rememberWalks([{ from: withPlans, to: MAIN_QUAD, meters: 8000 }]);
    expect(fills(buildBuildingDetails(withPlans, actions()))).toEqual(["100%"]);
  });

  it("draws a bar for each class once there are several, in the order they were added", () => {
    const quadClass: CampusClass = { ...cs124, id: "b", name: "MATH 231", ...MAIN_QUAD, addedAt: 0 };
    rememberWalks([{ from: withPlans, to: siebel, meters: 1600 }, { from: withPlans, to: MAIN_QUAD, meters: 560 }]);
    const rows = [...buildBuildingDetails(withPlans, actions([cs124, quadClass])).querySelectorAll(".walk-bar")];
    expect(rows.map((row) => row.textContent)).toEqual(["MATH 2317 min", "CS 12420 min"]);
  });
});
