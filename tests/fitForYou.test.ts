// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { type ApartmentNeeds, NO_NEEDS } from "../src/apartmentNeeds.ts";
import { buildingRating } from "../src/apartmentRating.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { checkNeeds } from "../src/needsFit.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";

function building(name: string, plans: { bedrooms: number; rentPerBedMin: number }[] | null): BuildingWithDetails {
  return {
    id: name.toLowerCase(),
    name,
    addressOnly: false,
    address: "707 S 4th St",
    latitude: MAIN_QUAD.latitude + 0.002,
    longitude: MAIN_QUAD.longitude,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    ...(plans ? { listing: { landlord: "Test", url: "https://example.com", checkedOn: "2026-11-01", floorPlans: cleanFloorPlans(plans) } } : {}),
  };
}

const seven07 = building("Seven07", [{ bedrooms: 2, rentPerBedMin: 900 }]);
const unlisted = building("Mystery Place", null);
const wants = (changes: Partial<ApartmentNeeds>): ApartmentNeeds => ({ ...NO_NEEDS, ...changes });
const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };

function panelFor(place: BuildingWithDetails, needs: ApartmentNeeds, onChooseNeeds = vi.fn()) {
  return buildBuildingDetails(place, { ...actions, fit: { needs: () => needs, onChooseNeeds } });
}
const fit = (panel: HTMLElement) => panel.querySelector<HTMLElement>(".fit-for-you");
const checks = (panel: HTMLElement) => [...panel.querySelectorAll(".fit-for-you__checks li")].map((item) => [item.className, item.textContent]);

describe("buildingRating", () => {
  it("rates a building from the same checks as Compare's Fits your needs, so the two agree", () => {
    const needs = wants({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 3 });
    const compareChecks = checkNeeds({ apartment: savedBuildingToApartment(seven07), building: seven07 }, needs, []);
    const rating = buildingRating(seven07, needs, [])!;
    expect(rating.met).toEqual(compareChecks.filter((check) => check.result === "yes").map((check) => check.text));
    expect(rating.missed).toEqual(compareChecks.filter((check) => check.result === "no").map((check) => check.text));
    expect(rating.score).toBe(5);
  });
});

describe("Fit for you, in an apartment's panel", () => {
  it("sits right under the price, with the score out of 10 and what matches and doesn't", () => {
    const panel = panelFor(seven07, wants({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 3 }));
    const summary = panel.querySelector(".apartment-details")!;
    expect(summary.children[1].className).toBe("apartment-details__rent");
    expect(summary.children[2]).toBe(fit(panel));
    expect(fit(panel)!.querySelector(".fit-for-you__label")!.textContent).toBe("Fit for you");
    expect(fit(panel)!.querySelector(".fit-for-you__score")!.textContent).toBe("5/10");
    expect(fit(panel)!.dataset.level).toBe("mid");
    expect(checks(panel)).toEqual([
      ["met", "✓ $900/bed"],
      ["missed", "✗ No 3 bed"],
    ]);
  });

  it("is a high score when everything you asked for matches", () => {
    const panel = panelFor(seven07, wants({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 }));
    expect(fit(panel)!.querySelector(".fit-for-you__score")!.textContent).toBe("10/10");
    expect(fit(panel)!.dataset.level).toBe("high");
  });

  it("says what we don't know rather than guessing, with no score when nothing can be checked", () => {
    const panel = panelFor(unlisted, wants({ minRentPerBed: 800, maxRentPerBed: 1000 }));
    expect(fit(panel)!.querySelector(".fit-for-you__score")!.textContent).toBe("?/10");
    expect(fit(panel)!.dataset.level).toBe("unknown");
    expect(checks(panel)).toEqual([["unknown", expect.stringMatching(/^\? /)]]);
  });

  it("asks you to choose what you're looking for when you haven't yet, opening Search", () => {
    const onChooseNeeds = vi.fn();
    const panel = panelFor(seven07, NO_NEEDS, onChooseNeeds);
    expect(fit(panel)!.querySelector(".fit-for-you__score")).toBeNull();
    const link = fit(panel)!.querySelector<HTMLButtonElement>("button")!;
    expect(fit(panel)!.textContent).toBe("Choose what you're looking for to see how well it fits");
    link.click();
    expect(onChooseNeeds).toHaveBeenCalled();
  });

  it("isn't there where the panel has no needs to check against", () => {
    expect(fit(buildBuildingDetails(seven07, actions))).toBeNull();
  });
});
