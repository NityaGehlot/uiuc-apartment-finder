// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { type CampusBuilding, findBuilding, suggestBuildings } from "../src/myClasses.ts";
import { attachSuggestions } from "../src/suggestionList.ts";

/** The app's real campus buildings, so the abbreviations are checked against names that actually exist. */
const campusBuildings: CampusBuilding[] = JSON.parse(readFileSync("public/data/campus-buildings.json", "utf8")).buildings;
const names = (typed: string) => suggestBuildings(typed, campusBuildings).map((suggestion) => suggestion.building.name);

describe("suggestBuildings", () => {
  it("knows the abbreviations students use, like CIF", () => {
    expect(names("cif")[0]).toBe("Campus Instructional Facility");
    expect(suggestBuildings("CIF", campusBuildings)[0].abbreviation).toBe("CIF");
  });

  it.each([
    ["ECEB", "Electrical and Computer Engineering Building"],
    ["DCL", "Digital Computer Laboratory"],
    ["BIF", "Business Instructional Facility"],
    ["ARC", "Activities and Recreation Center"],
    ["CRCE", "Campus Recreation Center East"],
    ["NCSA", "National Center for Supercomputing Applications"],
    ["MSEB", "Materials Science & Engineering Building"],
    ["MEL", "Mechanical Engineering Lab"],
    ["THB", "Temple Hoyne Buell Hall"],
    ["KCPA", "Krannert Center for the Performing Arts"],
    ["FLB", "Literatures, Cultures & Linguistics Building"],
    ["LCLB", "Literatures, Cultures & Linguistics Building"],
    ["RAL", "Roger Adams Laboratory"],
    ["SC", "Siebel Center for Computer Science"],
    ["Union", "Illini Union"],
  ])("%s means %s", (abbreviation, fullName) => {
    expect(names(abbreviation)[0]).toBe(fullName);
  });

  it("matches any part of a name, ignoring capitals", () => {
    expect(names("siebel")).toEqual(["Siebel Center for Computer Science", "Siebel Center for Design"]);
    expect(names("instructional")).toContain("Campus Instructional Facility");
  });

  it("puts names that start with what you typed before ones that only contain it", () => {
    const loo = names("loo");
    expect(loo[0]).toBe("Loomis Laboratory of Physics");
  });

  it("only suggests buildings where classes could meet, and at most six", () => {
    expect(names("apartments")).toEqual([]);
    expect(suggestBuildings("a", campusBuildings).length).toBeLessThanOrEqual(6);
    expect(names("")).toEqual([]);
  });
});

describe("findBuilding", () => {
  it("accepts an abbreviation typed in full, so 'CIF' + Add class works", () => {
    expect(findBuilding("cif", campusBuildings)?.name).toBe("Campus Instructional Facility");
    expect(findBuilding(" Campus Instructional Facility ", campusBuildings)?.name).toBe("Campus Instructional Facility");
    expect(findBuilding("not a building", campusBuildings)).toBeNull();
  });
});

describe("the suggestion list under a box", () => {
  let input: HTMLInputElement;
  beforeEach(() => {
    document.body.innerHTML = `<label>Building <input name="building" /></label>`;
    input = document.querySelector("input")!;
    attachSuggestions(
      input,
      (typed) => suggestBuildings(typed, campusBuildings).map((suggestion) => ({ value: suggestion.building.name, label: suggestion.building.name, detail: suggestion.abbreviation })),
      { emptyMessage: "No matching building. Check the spelling or try its full name." },
    );
  });

  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  const press = (key: string) => input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

  it("pops up under the box as you type, with the abbreviation shown", () => {
    type("cif");
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(options()[0].textContent).toContain("Campus Instructional Facility");
    expect(options()[0].textContent).toContain("CIF");
  });

  it("bolds the part of the name you typed", () => {
    type("instruct");
    expect(options()[0].querySelector("strong")!.textContent).toBe("Instruct");
  });

  it("fills the box when a suggestion is clicked", () => {
    type("cif");
    options()[0].dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    expect(input.value).toBe("Campus Instructional Facility");
    expect(options()).toHaveLength(0);
  });

  it("works from the keyboard: arrows to move, Enter to pick, Esc to close", () => {
    type("siebel");
    press("ArrowDown");
    press("ArrowDown");
    expect(options()[1].getAttribute("aria-selected")).toBe("true");
    press("Enter");
    expect(input.value).toBe("Siebel Center for Design");

    type("siebel");
    press("Escape");
    expect(options()).toHaveLength(0);
    expect(input.getAttribute("aria-expanded")).toBe("false");
  });

  it("says so when nothing matches", () => {
    type("zzzz");
    expect(document.querySelector(".suggestions__empty")!.textContent).toBe("No matching building. Check the spelling or try its full name.");
  });
});
