// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { setUpDetailsPanel } from "../src/detailsPanel.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import type { RentScale } from "../src/rentBar.ts";

const building: BuildingWithDetails = {
  id: "a",
  name: "Test Place",
  addressOnly: false,
  address: "",
  ...MAIN_QUAD,
  website: null,
  landlord: null,
  floors: null,
  details: { rentPerPersonFrom: 750 },
};

let scale: RentScale;
const content = () => document.querySelector<HTMLElement>("#details-content")!;
const setUp = () =>
  setUpDetailsPanel({ isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {}, rentScale: () => scale }, () => {});

beforeEach(() => {
  scale = { lowest: 500, highest: 1500, wantedFrom: null, wantedTo: null };
  document.body.innerHTML = '<div id="details-panel" hidden><button id="details-close"></button><div id="details-content"></div></div>';
});

describe("the details panel's motion", () => {
  it("plays when an apartment opens, not when what's showing is redrawn", () => {
    const panel = setUp();
    panel.show({ kind: "building", building });
    expect(content().dataset.entering).toBe("true");
    panel.refresh();
    expect(content().dataset.entering).toBeUndefined();
  });
});

describe("an apartment left open", () => {
  const panelBox = () => document.querySelector<HTMLElement>("#details-panel")!;

  it("is put away on screens it isn't part of, and comes back with nothing typed lost", () => {
    const panel = setUp();
    panel.show({ kind: "building", building });
    const name = content().querySelector("h3");
    panel.setAside(true);
    expect(panelBox().classList.contains("off-screen")).toBe(true);
    panel.setAside(false);
    expect(panelBox().classList.contains("off-screen")).toBe(false);
    expect(content().querySelector("h3")).toBe(name);
  });

  it("shows on those screens once one is picked there", () => {
    const panel = setUp();
    panel.setAside(true);
    panel.show({ kind: "building", building });
    expect(panelBox().classList.contains("off-screen")).toBe(false);
  });
});

describe("changing the price range while an apartment is open", () => {
  it("moves the range on its rent bar without redrawing the rest, so nothing typed is lost", () => {
    const panel = setUp();
    panel.show({ kind: "building", building });
    const name = content().querySelector("h3");
    expect(content().querySelector(".rent-bar__wanted")).toBeNull();
    scale = { ...scale, wantedFrom: 700, wantedTo: 800 };
    panel.refreshRentBar();
    expect(content().querySelector(".rent-bar__wanted")).not.toBeNull();
    expect(content().querySelector("h3")).toBe(name);
  });
});

describe("an apartment's website", () => {
  const show = (website: string | null) => {
    setUp().show({ kind: "building", building: { ...building, website } });
    return { note: content().querySelector(".building-details__no-website"), button: content().querySelector(".building-details__website")!.textContent };
  };

  it("says when there isn't one, above a button to search for the building", () => {
    const { note, button } = show(null);
    expect(note!.textContent).toBe("No website found");
    expect(button).toContain("Search for this building");
  });

  it("says nothing extra when there is one", () => {
    const { note, button } = show("https://example.com/");
    expect(note).toBeNull();
    expect(button).toContain("Visit website");
  });
});
