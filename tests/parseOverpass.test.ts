import { describe, expect, it } from "vitest";
import { parseOverpassBuildings } from "../scripts/parseOverpass.ts";

const response = {
  elements: [
    { center: { lat: 40.1138, lon: -88.2249 }, tags: { building: "university", name: "Siebel Center for Computer Science" } },
    { center: { lat: 40.1084, lon: -88.2272 }, tags: { building: "university", name: "Siebel Center for Computer Science" } },
    { center: { lat: 40.11, lon: -88.23 }, tags: { building: "apartments", name: "The Dean" } },
    { center: { lat: 40.11, lon: -88.23 }, tags: { building: "parking", name: "Lot E14 Garage" } },
    { center: { lat: 40.11, lon: -88.23 }, tags: { building: "yes", name: "F29" } },
    { center: { lat: 40.11, lon: -88.23 }, tags: { building: "yes" } },
    { tags: { building: "university", name: "No Location Hall" } },
  ],
};

describe("parseOverpassBuildings", () => {
  const buildings = parseOverpassBuildings(response);

  it("keeps named buildings once each, sorted by name", () => {
    expect(buildings.map((building) => building.name)).toEqual(["Siebel Center for Computer Science", "The Dean"]);
  });

  it("skips parking garages, short codes, unnamed buildings, and buildings without a location", () => {
    const names = buildings.map((building) => building.name);
    expect(names).not.toContain("Lot E14 Garage");
    expect(names).not.toContain("F29");
    expect(names).not.toContain("No Location Hall");
  });

  it("labels campus buildings before apartments", () => {
    const [siebel, dean] = buildings;
    expect(siebel).toMatchObject({ kind: "university", latitude: 40.1138, longitude: -88.2249, labelPriority: 0 });
    expect(dean.labelPriority).toBeGreaterThan(siebel.labelPriority);
  });
});
