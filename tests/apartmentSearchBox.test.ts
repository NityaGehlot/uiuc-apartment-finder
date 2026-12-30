// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { setUpApartmentSearchBox } from "../src/apartmentSearchBox.ts";
import type { CampusBuilding } from "../src/myClasses.ts";
import { setUpScreens, showScreen } from "../src/screens.ts";

function apartment(name: string, address: string): BuildingWithDetails {
  return { id: name.toLowerCase(), name, addressOnly: false, address, latitude: 40.11, longitude: -88.23, website: null, landlord: null, floors: null, details: {} };
}

const seven07 = apartment("Seven07", "707 S 4th St");
const siebelPlace = apartment("Siebel Place Lofts", "1 Lofts Ln");
const siebelCenter: CampusBuilding = { name: "Siebel Center for Computer Science", kind: "university", latitude: 40.1138, longitude: -88.2249 };
const cif: CampusBuilding = { name: "Campus Instructional Facility", kind: "university", latitude: 40.1125, longitude: -88.2284 };

let pickedApartment: Mock<(building: BuildingWithDetails) => void>;
let pickedCampus: Mock<(building: CampusBuilding) => void>;

beforeEach(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  history.replaceState(null, "", "/#apartments");
  setUpScreens();
  pickedApartment = vi.fn<(building: BuildingWithDetails) => void>();
  pickedCampus = vi.fn<(building: CampusBuilding) => void>();
  const box = setUpApartmentSearchBox({ onPickApartment: pickedApartment, onPickCampus: pickedCampus });
  box.setBuildings([seven07, siebelPlace]);
  box.setCampusBuildings([siebelCenter, cif]);
});

const input = () => document.querySelector<HTMLInputElement>("#apartment-search-input")!;
const type = (text: string) => {
  input().value = text;
  input().dispatchEvent(new Event("input"));
};
const results = () =>
  [...document.querySelectorAll<HTMLElement>(".apartment-search__result")].map((result) => [
    result.querySelector("strong")!.textContent,
    result.querySelector(".apartment-search__kind")?.textContent ?? null,
  ]);

describe("the search box on the map", () => {
  it("sits on the map itself, like Google Maps, on both screens", () => {
    expect(document.querySelector("#map-section .map-layout #apartment-search")).not.toBeNull();
    expect(document.querySelector("#apartment-search")!.hasAttribute("data-screens")).toBe(false);
  });

  it("finds only apartments on the Apartments screen", () => {
    expect(input().placeholder).toBe("Search apartments");
    type("siebel");
    expect(results()).toEqual([["Siebel Place Lofts", null]]);
  });

  it("finds apartments and campus buildings on My classes, labeled so you can tell them apart", () => {
    showScreen("classes");
    expect(input().placeholder).toBe("Search apartments or campus buildings");
    type("siebel");
    expect(results()).toEqual([
      ["Siebel Place Lofts", "Apartment"],
      ["Siebel Center for Computer Science", "Campus building"],
    ]);
  });

  it("knows campus buildings by their short names", () => {
    showScreen("classes");
    type("CIF");
    expect(results()).toEqual([["Campus Instructional Facility", "Campus building"]]);
  });

  it("suggests apartments for a typo, but not beside a campus building that matches as typed", () => {
    type("sevn07");
    expect(results().map(([name]) => name)).toEqual(["Seven07"]);
    showScreen("classes");
    type("siebel center");
    expect(results()).toEqual([["Siebel Center for Computer Science", "Campus building"]]);
  });

  it("shows a picked campus building on the map, and a picked apartment the usual way", () => {
    showScreen("classes");
    type("siebel");
    document.querySelectorAll<HTMLElement>(".apartment-search__result")[1].dispatchEvent(new MouseEvent("mousedown", { cancelable: true }));
    expect(pickedCampus).toHaveBeenCalledWith(siebelCenter);
    expect(input().value).toBe("Siebel Center for Computer Science");

    type("seven");
    input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(pickedApartment).toHaveBeenCalledWith(seven07);
  });

  it("keeps each screen's own search: nothing carries over, and coming back shows what you had", () => {
    type("seven");
    input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(input().value).toBe("Seven07");
    showScreen("classes");
    expect(input().value).toBe("");
    expect(document.querySelector<HTMLElement>("#apartment-search-results")!.hidden).toBe(true);

    type("zzz");
    showScreen("apartments");
    expect(input().value).toBe("Seven07");
    expect(document.querySelector<HTMLElement>("#apartment-search-message")!.hidden).toBe(true);

    showScreen("classes");
    expect(input().value).toBe("zzz");
  });

  it("says what it looked for when nothing matches", () => {
    type("zzz");
    expect(document.querySelector("#apartment-search-message")!.textContent).toBe('No apartments match "zzz". Try a street name, or add it yourself.');
    showScreen("classes");
    type("zzz");
    expect(document.querySelector("#apartment-search-message")!.textContent).toBe('No apartments or campus buildings match "zzz". Try a street name.');
  });
});
