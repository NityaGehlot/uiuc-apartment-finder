import { readFileSync } from "node:fs";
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

describe("searchBuildings with imperfect typing", () => {
  const hub = building("Hub Champaign Daniel", "601 East Daniel Street, Champaign");
  const lofts = building("Lofts 54", "54 East Chalmers Street, Champaign");
  const suites = building("The Suites at Third", "707 South Third Street, Champaign");
  const all = [...buildings, hub, lofts, suites];
  const found = (query: string) => searchBuildings(query, all).map((match) => match.name);

  it("ignores spaces in the wrong place", () => {
    expect(found("Seven 07")).toEqual(["Seven07"]);
    expect(found("lofts54")).toEqual(["Lofts 54"]);
  });

  it("ignores extra words like \"the\" and \"apartments\" when they'd leave nothing", () => {
    expect(found("the hub")).toEqual(["Hub Champaign Daniel"]);
    expect(found("icon apartments")).toEqual(["Icon"]);
    expect(found("the suites")).toEqual(["The Suites at Third"]);
  });

  it("forgives a missing, extra, wrong, or swapped letter", () => {
    expect(found("sevn07")).toEqual(["Seven07"]);
    expect(found("healley")).toEqual(["Icon"]);
    expect(found("suitas")).toEqual(["The Suites at Third"]);
    expect(found("chamlers")).toEqual(["Lofts 54"]);
  });

  it("never guesses at numbers, since 707 and 708 are different places", () => {
    expect(found("seven08")).toEqual([]);
    expect(found("508 s fifth")).toEqual([]);
  });

  it("doesn't guess from very short words, or when something matches as typed", () => {
    expect(found("icn")).toEqual([]);
    const greene = building("Greene House", "1 Oak Street, Urbana");
    const green = building("Green Tower", "2 Oak Street, Urbana");
    expect(searchBuildings("greene", [green, greene]).map(({ name }) => name)).toEqual(["Greene House"]);
  });

  it("can be told not to guess", () => {
    expect(searchBuildings("sevn07", all, { guess: false })).toEqual([]);
  });

  it("finds every named building on our map with any one letter of its longest word missing", () => {
    const real = (JSON.parse(readFileSync("public/data/apartment-buildings.json", "utf8")) as { buildings: ApartmentBuilding[] }).buildings.filter(({ addressOnly }) => !addressOnly);
    expect(real.length).toBeGreaterThan(50);
    const missed: string[] = [];
    for (const { name } of real) {
      const longest = name.split(/[^A-Za-z]+/).sort((a, b) => b.length - a.length)[0];
      for (let index = 1; longest.length > 4 && index < longest.length; index++) {
        const typed = name.replace(longest, longest.slice(0, index) + longest.slice(index + 1));
        if (!searchBuildings(typed, real).some((match) => match.name === name)) {
          missed.push(`${typed} (${name})`);
        }
      }
    }
    expect(missed).toEqual([]);
  });
});
