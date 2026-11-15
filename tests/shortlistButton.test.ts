// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { buildBuildingPin, markPinShortlisted } from "../src/mapView.ts";

const seven07: BuildingWithDetails = {
  id: "seven07",
  name: "Seven07",
  addressOnly: false,
  address: "707 S 4th St",
  latitude: 40.11,
  longitude: -88.23,
  website: null,
  landlord: null,
  floors: null,
  details: {},
};
const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };
const shortlistButton = (panel: HTMLElement) => panel.querySelector<HTMLButtonElement>(".building-details__shortlist");

describe("Add to group shortlist, in an apartment's panel", () => {
  it("isn't there for someone who isn't in a roommate group", () => {
    expect(shortlistButton(buildBuildingDetails(seven07, { ...actions, shortlist: { state: () => null, add: async () => {} } }))).toBeNull();
  });

  it("adds the apartment to the group's shortlist", async () => {
    const add = vi.fn(async () => {});
    const panel = buildBuildingDetails(seven07, { ...actions, shortlist: { state: () => "can-add", add } });
    const button = shortlistButton(panel)!;
    expect(button.textContent).toBe("+ Add to group shortlist");
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe("✓ On the group shortlist"));
    expect(add).toHaveBeenCalledWith(seven07);
    expect(button.disabled).toBe(true);
  });

  it("says when it's already on the shortlist", () => {
    const button = shortlistButton(buildBuildingDetails(seven07, { ...actions, shortlist: { state: () => "added", add: async () => {} } }))!;
    expect(button.textContent).toBe("✓ On the group shortlist");
    expect(button.disabled).toBe(true);
  });
});

describe("a shortlisted apartment's pin", () => {
  it("is marked, so the Roommates map can show just the shortlist", () => {
    const pin = buildBuildingPin(seven07);
    markPinShortlisted(pin, true);
    expect(pin.classList.contains("apartment-pin--shortlisted")).toBe(true);
    markPinShortlisted(pin, false);
    expect(pin.classList.contains("apartment-pin--shortlisted")).toBe(false);
  });
});
