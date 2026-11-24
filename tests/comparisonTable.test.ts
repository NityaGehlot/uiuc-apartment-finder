// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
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
    <table id="comparison-table"></table>`;
  table = new ComparisonTable(document.querySelector("#comparison-table")!, document.querySelector("#compare-sort")!, {
    onSelect: (id) => selected.push(id),
    onRemove: () => {},
    onChooseNeeds: () => choseNeeds++,
    buildingFor: (id) => buildings.find((candidate) => candidate.id === id),
  });
  table.showApartments(buildings.map((building) => savedBuildingToApartment(building)));
});

const headers = () => [...document.querySelectorAll("#comparison-table thead th")].map((header) => header.textContent);
const rowTitles = () => [...document.querySelectorAll("#comparison-table tbody tr")].map((row) => row.querySelector("td")!.firstChild!.textContent);
const fitCell = (rowIndex: number) => document.querySelectorAll("#comparison-table tbody tr")[rowIndex].querySelectorAll("td")[1];

describe("Compare and your needs", () => {
  it("adds a 'Fits your needs' column next to the apartment's name", () => {
    expect(headers().slice(0, 2)).toEqual(["Apartment", "Fits your needs"]);
  });

  it("asks you to choose what you're looking for before anything is chosen", () => {
    expect(fitCell(0).textContent).toBe("Choose what you're looking for in Search");
  });

  it("opens Search when that prompt is clicked, without also finding the row on the map", () => {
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
    expect(badges[0].closest("tr")!.querySelector("td")!.firstChild!.textContent).toBe("Good Fit");
    expect(badges[0].textContent).toBe("Best for you");

    table.showNeeds(NO_NEEDS);
    expect(document.querySelectorAll("#comparison-table .best-fit-badge")).toHaveLength(0);
  });

  it("sorts best fit first from the Sort by menu", () => {
    table.showNeeds(chosen);
    expect(rowTitles()).toEqual(["Pricey Place", "Good Fit"]);
    const sort = document.querySelector<HTMLSelectElement>("#compare-sort")!;
    sort.value = "fit";
    sort.dispatchEvent(new Event("change"));
    expect(rowTitles()).toEqual(["Good Fit", "Pricey Place"]);
  });

  it("explains when a choice was set aside because none of the saved apartments meets it", () => {
    const note = document.querySelector<HTMLElement>("#compare-fit-note")!;
    table.showNeeds({ ...chosen, bedrooms: 5 });
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe("None of your saved apartments has 5+ bed, so “Best for you” is based on your other choices.");
    expect(document.querySelector(".best-fit-badge")!.closest("tr")!.querySelector("td")!.firstChild!.textContent).toBe("Good Fit");
    table.showNeeds(chosen);
    expect(note.hidden).toBe(true);
  });
});
