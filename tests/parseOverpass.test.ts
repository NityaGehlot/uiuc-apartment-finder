import { describe, expect, it } from "vitest";
import { parseApartmentBuildings, parseOverpassBuildings, shortAddress } from "../scripts/parseOverpass.ts";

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
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "apartments", name: "Sherman Hall", website: "https://housing.illinois.edu/sherman" } },
      {
        center: { lat: 40.108, lon: -88.233 },
        tags: { building: "apartments", "addr:housenumber": "509", "addr:street": "South Fifth Street", operator: "JSM" },
      },
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "residential", "addr:housenumber": "12", "addr:street": "Elm Street" } },
      { center: { lat: 40.1, lon: -88.2 }, tags: { building: "apartments" } },
    ],
  });

  it("keeps each named apartment building once, with its address, website, and floors", () => {
    const named = apartments.filter((apartment) => !apartment.addressOnly);
    expect(named).toHaveLength(1);
    expect(named[0]).toMatchObject({
      name: "Seven07",
      address: "707 South Fourth Street, Champaign",
      website: "https://liveseven07.com",
      floors: 13,
      landlord: null,
    });
  });
});

describe("parseApartmentBuildings with address-only buildings", () => {
  it("names unnamed apartment buildings by short address, and skips UIUC halls, houses, and buildings with no address", () => {
    const apartments = parseApartmentBuildings({
      elements: [
        { center: { lat: 40.1, lon: -88.2 }, tags: { building: "apartments", name: "Sherman Hall", website: "https://housing.illinois.edu/sherman" } },
        { center: { lat: 40.108, lon: -88.233 }, tags: { building: "apartments", "addr:housenumber": "509", "addr:street": "South Fifth Street", operator: "JSM" } },
        { center: { lat: 40.1, lon: -88.2 }, tags: { building: "residential", "addr:housenumber": "12", "addr:street": "Elm Street" } },
        { center: { lat: 40.1, lon: -88.2 }, tags: { building: "apartments" } },
      ],
    });
    expect(apartments).toEqual([
      expect.objectContaining({ name: "509 S Fifth St", addressOnly: true, address: "509 South Fifth Street, Champaign", landlord: "JSM" }),
    ]);
  });
});

describe("the city in an apartment's address", () => {
  const addressAt = (lon: number, tags: Record<string, string> = {}) =>
    parseApartmentBuildings({
      elements: [{ center: { lat: 40.11, lon }, tags: { building: "apartments", "addr:housenumber": "202", "addr:street": "North Race Street", ...tags } }],
    })[0].address;

  it("goes by which side of Wright Street it's on when OpenStreetMap doesn't say", () => {
    expect(addressAt(-88.2087)).toBe("202 North Race Street, Urbana");
    expect(addressAt(-88.2353)).toBe("202 North Race Street, Champaign");
  });

  it("is OpenStreetMap's when it says", () => {
    expect(addressAt(-88.2353, { "addr:city": "Urbana" })).toBe("202 North Race Street, Urbana");
  });
});

describe("shortAddress", () => {
  it("abbreviates directions and street types", () => {
    expect(shortAddress("1107", "West Green Street")).toBe("1107 W Green St");
    expect(shortAddress("410", "North Lincoln Avenue")).toBe("410 N Lincoln Ave");
  });
});
