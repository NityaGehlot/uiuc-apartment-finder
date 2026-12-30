// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails, buildingFacts } from "../src/buildingDetails.ts";
import { createTravelPlanner } from "../src/classTravel.ts";
import { ComparisonTable } from "../src/comparisonTable.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import type { CampusClass } from "../src/myClasses.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";
import { forgetWalkTimes, rememberWalks } from "../src/walkTimes.ts";

const building: BuildingWithDetails = {
  id: "gregory place west",
  name: "Gregory Place West",
  addressOnly: false,
  address: "701 South Gregory Street, Urbana",
  latitude: 40.1045,
  longitude: -88.2205,
  website: null,
  landlord: null,
  floors: null,
  details: {},
};
const siebel = { latitude: 40.1138, longitude: -88.2249 };
const cs124: CampusClass = { id: "a", name: "CS 124", buildingName: "Siebel Center for Computer Science", ...siebel, addedAt: 1 };
const noActions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [cs124], nearbyPlaces: () => [], markPlaces: () => {} };

beforeEach(() => forgetWalkTimes());

describe("walking times shown in the app", () => {
  it("says the Main Quad walk along streets, or ≈ while it's an estimate", () => {
    expect(buildingFacts(building)).toContainEqual(expect.stringMatching(/^≈ \d+ min walk to the Main Quad$/));
    rememberWalks([{ from: building, to: MAIN_QUAD, meters: 560 }]);
    expect(buildingFacts(building)).toContain("7 min walk to the Main Quad");
  });

  it("gives the average walk to your classes in the side panel's stat row, marking estimates", () => {
    const walkStat = () => buildBuildingDetails(building, noActions).querySelector('.stat[data-stat="walk"]')!;
    expect(walkStat().querySelector("dd")!.textContent).toMatch(/^≈ \d+ min$/);
    expect(walkStat().querySelector("dt")!.textContent).toBe("to your classes");
    rememberWalks([{ from: building, to: siebel, meters: 1600 }]);
    expect(walkStat().querySelector("dd")!.textContent).toBe("20 min");
  });

  it("adds Getting to your classes, with every way of travel, when there's a planner", () => {
    const travel = createTravelPlanner({ route: async () => null, busTrip: null, walkMinutes: () => 20, pause: async () => {} });
    const details = buildBuildingDetails(building, { ...noActions, travel });
    expect(details.querySelector(".class-travel h4")!.textContent).toBe("Getting to your classes");
    expect(buildBuildingDetails(building, { ...noActions, travel, myClasses: () => [] }).querySelector(".class-travel")).toBeNull();
  });

  it("uses street walks in Compare, with the route's own distance", () => {
    document.body.innerHTML = `<select id="sort"></select><table id="table"></table>`;
    const table = new ComparisonTable(document.querySelector("#table")!, document.querySelector("#sort")!, {
      onSelect: () => {},
      onRemove: () => {},
      onChooseNeeds: () => {},
      buildingFor: () => building,
    });
    rememberWalks([
      { from: building, to: MAIN_QUAD, meters: 1609 },
      { from: building, to: siebel, meters: 1600 },
    ]);
    table.showClasses([cs124]);
    table.showApartments([savedBuildingToApartment(building)]);
    const cell = (label: string) => [...document.querySelectorAll("#table tbody tr")].find((row) => row.querySelector("th")!.textContent === label)!.querySelector("td")!.textContent;
    expect(cell("Walk to Quad")).toBe("20 min (1.0 mi)");
    expect(cell("Avg walk to classes")).toBe("20 min");
  });
});
