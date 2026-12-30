// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { Apartment } from "../src/apartment.ts";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { type ApartmentNeeds, NO_NEEDS } from "../src/apartmentNeeds.ts";
import { ComparisonTable } from "../src/comparisonTable.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";

function building(name: string, rentPerBedMin: number, blocksNorth: number): BuildingWithDetails {
  return {
    id: name.toLowerCase(),
    name,
    addressOnly: false,
    address: "",
    latitude: MAIN_QUAD.latitude + blocksNorth * 0.001,
    longitude: MAIN_QUAD.longitude,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    listing: { landlord: "JSM Living", url: "https://example.com", checkedOn: "2026-10-31", floorPlans: cleanFloorPlans([{ bedrooms: 2, rentPerBedMin }]) },
  };
}

const pricey = building("Pricey Place", 1500, 1);
const fits = building("Good Fit", 900, 3);
const buildings = [pricey, fits];
const chosen: ApartmentNeeds = { ...NO_NEEDS, minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 };

let table: ComparisonTable;
let choseNeeds: number;
let selected: string[];
beforeEach(() => {
  choseNeeds = 0;
  selected = [];
  document.body.innerHTML = `
    <select id="compare-sort"><option value="added">Order added</option><option value="newest">Newest first</option><option value="fit">Best fit</option></select>
    <p id="compare-fit-note" hidden></p>
    <input type="checkbox" id="compare-differences" /><p id="compare-hidden-note"></p>
    <table id="comparison-table"></table>`;
  table = new ComparisonTable(document.querySelector("#comparison-table")!, document.querySelector("#compare-sort")!, {
    onSelect: (id) => selected.push(id),
    onRemove: () => {},
    onChooseNeeds: () => choseNeeds++,
    buildingFor: (id) => buildings.find((candidate) => candidate.id === id),
  });
  table.showApartments(buildings.map((building) => savedBuildingToApartment(building)));
});

const labels = () => [...document.querySelectorAll("#comparison-table tbody th")].map((header) => header.textContent);
const names = () => [...document.querySelectorAll("#comparison-table thead .compare-name")].map((name) => name.textContent);
const rowOf = (label: string) => [...document.querySelectorAll("#comparison-table tbody tr")].find((row) => row.querySelector("th")?.textContent === label);
const cellsOf = (label: string) => [...(rowOf(label)?.querySelectorAll("td") ?? [])];
const fitCell = (index: number) => cellsOf("Fits your needs")[index];
const bestFitName = () => document.querySelector(".best-fit-badge")?.closest("th")?.querySelector(".compare-name")?.textContent;

describe("Compare and your needs", () => {
  it("puts apartments side by side, with 'Fits your needs' as the first row", () => {
    expect(names()).toEqual(["Pricey Place", "Good Fit"]);
    expect(labels().slice(0, 3)).toEqual(["Fits your needs", "Rent / person", "True monthly / person"]);
  });

  it("asks you to choose what you're looking for before anything is chosen", () => {
    expect(fitCell(0).textContent).toBe("Choose what you're looking for in Search");
  });

  it("opens Search when that prompt is clicked, without also finding an apartment on the map", () => {
    fitCell(0).querySelector("button")!.click();
    expect(choseNeeds).toBe(1);
    expect(selected).toEqual([]);
  });

  it("shows a check or cross for each need, and why", () => {
    table.showNeeds(chosen);
    const marks = (cell: HTMLElement) => [...cell.querySelectorAll("li")].map((item) => `${item.querySelector("svg")?.dataset.icon} ${item.textContent}`);
    expect(marks(fitCell(0))).toContain("x $1,500/bed (want $800 – $1,000)");
    expect(marks(fitCell(0))).toContain("check 2 bed");
    expect(marks(fitCell(1))).toContain("check $900/bed");
  });

  it("marks the apartment that fits best", () => {
    table.showNeeds(chosen);
    const badges = [...document.querySelectorAll("#comparison-table .best-fit-badge")];
    expect(badges).toHaveLength(1);
    expect(bestFitName()).toBe("Good Fit");
    expect(badges[0].textContent).toBe("Best for you");

    table.showNeeds(NO_NEEDS);
    expect(document.querySelectorAll("#comparison-table .best-fit-badge")).toHaveLength(0);
  });

  it("sorts best fit first from the Sort by menu", () => {
    table.showNeeds(chosen);
    expect(names()).toEqual(["Pricey Place", "Good Fit"]);
    const sort = document.querySelector<HTMLSelectElement>("#compare-sort")!;
    sort.value = "fit";
    sort.dispatchEvent(new Event("change"));
    expect(names()).toEqual(["Good Fit", "Pricey Place"]);
  });

  it("explains when a choice was set aside because none of the saved apartments meets it", () => {
    const note = document.querySelector<HTMLElement>("#compare-fit-note")!;
    table.showNeeds({ ...chosen, bedrooms: 5 });
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe("None of your saved apartments has 5+ bed, so “Best for you” is based on your other choices.");
    expect(bestFitName()).toBe("Good Fit");
    table.showNeeds(chosen);
    expect(note.hidden).toBe(true);
  });
});

/** An apartment typed in by hand, identical to the next except for what's given. */
const apartment = (title: string, values: Partial<Apartment> = {}): Apartment => ({
  id: title, source: "Added by you", title, address: "1 Green St", latitude: MAIN_QUAD.latitude + 0.003, longitude: MAIN_QUAD.longitude,
  monthlyRent: 900, rentIsPerPerson: true, bedrooms: 2, bathrooms: 1, squareFeet: 800, available: "8/1/27", petPolicy: "", listingUrl: null, photoUrl: null, ...values,
});
const bestIn = (label: string) => names().filter((_name, index) => cellsOf(label)[index].querySelector(".best-value"));

describe("the Best marker", () => {
  it("marks the lowest rent and true cost, the shortest walks, and the most amenities", () => {
    table.showClasses([{ id: "c", name: "CS 124", buildingName: "Siebel", latitude: MAIN_QUAD.latitude + 0.02, longitude: MAIN_QUAD.longitude, addedAt: 1 }]);
    table.showApartments([
      apartment("Cheap", { monthlyRent: 700, latitude: MAIN_QUAD.latitude + 0.008 }),
      apartment("Close", { latitude: MAIN_QUAD.latitude + 0.001, amenities: ["Gym"] }),
      apartment("Fancy", { monthlyRent: 1200, latitude: MAIN_QUAD.latitude + 0.015, amenities: ["Gym", "Pool"] }),
    ]);
    expect(bestIn("Rent / person")).toEqual(["Cheap"]);
    expect(bestIn("True monthly / person")).toEqual(["Cheap"]);
    expect(bestIn("Walk to Quad")).toEqual(["Close"]);
    expect(bestIn("Avg walk to classes")).toEqual(["Fancy"]);
    expect(bestIn("Amenities")).toEqual(["Fancy"]);
    expect(cellsOf("Rent / person")[0].querySelector(".best-value")!.textContent).toBe("Best");
  });

  it("marks ties together, but nobody when they're all the same", () => {
    table.showApartments([apartment("A", { monthlyRent: 700 }), apartment("B", { monthlyRent: 700 }), apartment("C")]);
    expect(bestIn("Rent / person")).toEqual(["A", "B"]);
    expect(bestIn("Walk to Quad")).toEqual([]);
  });

  it("treats rents that show as the same dollars as a tie", () => {
    table.showApartments([apartment("A", { monthlyRent: 707.5 }), apartment("B", { monthlyRent: 708 }), apartment("C")]);
    expect(bestIn("Rent / person")).toEqual(["A", "B"]);
  });

  it("needs two known values to call one of them best", () => {
    table.showApartments([apartment("Known"), apartment("Unknown", { monthlyRent: null })]);
    expect(bestIn("Rent / person")).toEqual([]);
    table.showApartments([apartment("Alone")]);
    expect(document.querySelector(".best-value")).toBeNull();
  });

  it("never picks a fully leased apartment, since you can't rent it", () => {
    table.showApartments([apartment("Leased", { monthlyRent: 500, available: "Leased" }), apartment("Open", { monthlyRent: 700 }), apartment("Pricier")]);
    expect(bestIn("Rent / person")).toEqual(["Open"]);
  });

  it("doesn't judge things that depend on taste or on the number of bedrooms", () => {
    table.showApartments([apartment("Small", { bedrooms: 1, squareFeet: 500, monthlyRent: 800 }), apartment("Big", { bedrooms: 4, squareFeet: 1400, bathrooms: 2 })]);
    for (const label of ["Beds", "Baths", "Sq ft", "Listed rent"]) {
      expect(bestIn(label), label).toEqual([]);
    }
  });
});

describe("Only show differences", () => {
  const toggle = () => document.querySelector<HTMLInputElement>("#compare-differences")!;
  const note = () => document.querySelector("#compare-hidden-note")!.textContent;
  const turnOn = () => {
    toggle().checked = true;
    toggle().dispatchEvent(new Event("change"));
  };

  it("hides the rows where every apartment is the same, says how many, and brings them back", () => {
    table.showApartments([apartment("A", { monthlyRent: 700 }), apartment("B", { address: "2 Green St" })]);
    const all = labels();
    expect(all).toContain("Beds");
    turnOn();
    expect(labels()).toEqual(["Rent / person", "True monthly / person", "Listed rent", "Address"]);
    expect(note()).toBe(`${all.length - 4} matching rows hidden`);
    toggle().checked = false;
    toggle().dispatchEvent(new Event("change"));
    expect(labels()).toEqual(all);
    expect(note()).toBe("");
  });

  it("keeps a row where only some apartments match", () => {
    table.showApartments([apartment("A"), apartment("B"), apartment("C", { bedrooms: 3 })]);
    turnOn();
    expect(labels()).toContain("Beds");
  });

  it("can't be used with fewer than two apartments, and hides nothing", () => {
    turnOn();
    table.showApartments([apartment("Alone")]);
    expect(toggle().disabled).toBe(true);
    expect(labels()).toContain("Beds");
    table.showApartments([apartment("A"), apartment("B")]);
    expect(toggle().disabled).toBe(false);
  });

  it("says so when the apartments match on everything", () => {
    table.showApartments([apartment("A"), apartment("B")]);
    turnOn();
    expect(document.querySelector("#comparison-table tbody")!.textContent).toBe("These apartments match on everything here.");
  });
});

describe("Compare's apartment headings", () => {
  it("finds an apartment on the map when its name is clicked", () => {
    document.querySelectorAll<HTMLButtonElement>(".compare-name")[1].click();
    expect(selected).toEqual(["saved:good fit"]);
  });

  it("invites you to save places when there are none", () => {
    table.showApartments([]);
    expect(document.querySelector("#comparison-table")!.textContent).toContain("Save places to compare them here.");
  });
});
