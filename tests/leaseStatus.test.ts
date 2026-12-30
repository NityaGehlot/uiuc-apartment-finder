// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { type BuildingListing, cleanFloorPlans, describeLeaseStatus, isFullyLeased } from "../src/listings.ts";
import { buildBuildingPin } from "../src/mapView.ts";

function listing(availability: (string | undefined)[]): BuildingListing {
  return {
    landlord: "Green Street Realty",
    url: "https://www.greenstrealty.com/properties/profile/example",
    checkedOn: "2026-10-31",
    floorPlans: cleanFloorPlans(availability.map((available, index) => ({ name: `${index + 1} Bedroom`, bedrooms: index + 1, rentPerBedMin: 900, available }))),
  };
}

function building(buildingListing?: BuildingListing): BuildingWithDetails {
  return {
    id: "europa house|example",
    name: "Europa House",
    addressOnly: false,
    address: "",
    latitude: 40.11,
    longitude: -88.23,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    listing: buildingListing,
  };
}

const noActions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };

describe("isFullyLeased", () => {
  it("is true only when every layout on the landlord's page says Leased", () => {
    expect(isFullyLeased(listing(["Leased", "Leased", "Leased"]))).toBe(true);
    expect(isFullyLeased(listing(["Leased", "August 2027", "Leased"]))).toBe(false);
    expect(isFullyLeased(listing(["August 2027"]))).toBe(false);
  });

  it("doesn't guess for buildings with no floor plans", () => {
    expect(isFullyLeased(undefined)).toBe(false);
  });
});

describe("describeLeaseStatus", () => {
  it("says when the landlord's page was read, and Fully leased when nothing is left", () => {
    expect(describeLeaseStatus(listing(["Leased", "Leased", "Leased"]))).toBe("Fully leased · Checked Oct 31");
    // How many layouts are open is one of the key numbers, so it isn't repeated.
    expect(describeLeaseStatus(listing(["Leased", "August 2027", "Available Now"]))).toBe("Checked Oct 31");
    expect(describeLeaseStatus(listing([undefined, undefined]))).toBe("Checked Oct 31");
  });

  it("says nothing without a landlord's page", () => {
    expect(describeLeaseStatus(undefined)).toBeNull();
  });
});

describe("leased buildings in the app", () => {
  it("grays out a fully leased building's pin and says so to screen readers", () => {
    const pin = buildBuildingPin(building(listing(["Leased", "Leased"])));
    expect(pin.classList.contains("apartment-pin--leased")).toBe(true);
    expect(pin.getAttribute("aria-label")).toMatch(/fully leased/);
  });

  it("leaves pins for buildings with open layouts, or no floor plans, as they were", () => {
    expect(buildBuildingPin(building(listing(["Leased", "August 2027"]))).classList.contains("apartment-pin--leased")).toBe(false);
    expect(buildBuildingPin(building()).classList.contains("apartment-pin--leased")).toBe(false);
  });

  it("puts the availability near the top of the details panel", () => {
    const details = buildBuildingDetails(building(listing(["Leased", "Leased"])), noActions);
    const status = details.querySelector<HTMLElement>(".building-details__availability");
    expect(status?.textContent).toBe("Fully leased · Checked Oct 31");
    expect(status?.dataset.status).toBe("leased");
    expect(buildBuildingDetails(building(), noActions).querySelector(".building-details__availability")).toBeNull();
  });

  it("explains gray pins in the map key", () => {
    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
    expect(document.querySelector('#map-key .map-key__dot[data-kind="leased"]')).not.toBeNull();
  });
});
