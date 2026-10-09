import { describe, expect, it } from "vitest";
import { joinNeighborhoodRents } from "../scripts/parseRentData.ts";

describe("joinNeighborhoodRents", () => {
  const tracts = [
    { type: "Feature" as const, geometry: null, properties: { GEOID: "17019005702", NAME: "Census Tract 57.02" } },
    { type: "Feature" as const, geometry: null, properties: { GEOID: "17019000100", NAME: "Census Tract 1" } },
    { type: "Feature" as const, geometry: null, properties: { GEOID: "17019009999", NAME: "Census Tract 99.99" } },
  ];
  const acsRows = [
    ["B25064_001E", "B25064_001M", "state", "county", "tract"],
    ["1050", "120", "17", "019", "005702"],
    ["-666666666", "-222222222", "17", "019", "000100"],
  ];

  it("attaches each tract's median rent and turns Census 'no data' codes and missing tracts into null", () => {
    const features = joinNeighborhoodRents(tracts, acsRows);
    expect(features.map((feature) => feature.properties)).toEqual([
      { tract: "Census Tract 57.02", medianRent: 1050, marginOfError: 120 },
      { tract: "Census Tract 1", medianRent: null, marginOfError: null },
      { tract: "Census Tract 99.99", medianRent: null, marginOfError: null },
    ]);
  });
});
