import { describe, expect, it } from "vitest";
import { parseApartmentBuildings, parseOverpassBuildings } from "../scripts/parseOverpass.ts";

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

describe("parseApartmentBuildings", () => {
  const apartments = parseApartmentBuildings({
    elements: [
      {
        center: { lat: 40.1095, lon: -88.2353 },
        tags: {
          building: "apartments",
          name: "Seven07",
          "addr:housenumber": "707",
          "addr:street": "South Fourth Street",
          "addr:city": "Champaign",
          website: "https://liveseven07.com",
          "building:levels": "13",
        },
      },
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "apartments", name: "Seven07", "addr:housenumber": "707", "addr:street": "South Fourth Street" } },
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "dormitory", name: "Allen Hall" } },
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "apartments", name: "Sigma Alpha Epsilon" } },
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "university", name: "Siebel Center" } },
    ],
  });

  it("keeps each apartment building once, with its address, website, and floors", () => {
    expect(apartments).toHaveLength(1);
    expect(apartments[0]).toMatchObject({
      name: "Seven07",
      address: "707 South Fourth Street, Champaign",
      website: "https://liveseven07.com",
      floors: 13,
      landlord: null,
    });
  });
});
