import { describe, expect, it } from "vitest";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { MAX_SEARCH_RESULTS, searchBuildings } from "../src/apartmentSearch.ts";

function building(name: string, address: string, addressOnly = false): ApartmentBuilding {
  return { id: name.toLowerCase(), name, addressOnly, address, latitude: 40.11, longitude: -88.23, website: null, landlord: null, floors: null };
}

const seven07 = building("Seven07", "707 South Fourth Street, Champaign");
const icon = building("Icon", "309 East Healey Street, Champaign");
const fifth = building("509 S Fifth St", "509 South Fifth Street, Champaign", true);
const buildings = [fifth, icon, seven07];

const names = (query: string) => searchBuildings(query, buildings).map((match) => match.name);

describe("searchBuildings", () => {
  it("finds a building by name, ignoring capitals, while it's still being typed", () => {
    expect(names("SEVEN")).toEqual(["Seven07"]);
  });

  it("finds a building by its address", () => {
    expect(names("healey")).toEqual(["Icon"]);
  });

  it("treats short and long address words as the same", () => {
    expect(names("509 s fifth")).toEqual(["509 S Fifth St"]);
    expect(names("509 South 5th Street")).toEqual(["509 S Fifth St"]);
    expect(names("707 s 4th st.")).toEqual(["Seven07"]);
  });

  it("needs every typed word to match", () => {
    expect(names("seven07 healey")).toEqual([]);
  });

  it("lists named buildings before address-only ones", () => {
    expect(names("champaign")).toEqual(["Icon", "Seven07", "509 S Fifth St"]);
  });

  it("finds nothing for an empty box or an unknown place", () => {
    expect(names("   ")).toEqual([]);
    expect(names("zzzz")).toEqual([]);
  });

  it("keeps the list short", () => {
    const many = Array.from({ length: 20 }, (_, index) => building(`Green ${index}`, "Green Street"));
    expect(searchBuildings("green", many)).toHaveLength(MAX_SEARCH_RESULTS);
  });
});
