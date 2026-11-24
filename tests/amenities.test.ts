// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { amenityLabels, cleanAmenities, findAmenities } from "../src/amenities.ts";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { ComparisonTable } from "../src/comparisonTable.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";

describe("reading amenities from a landlord's page", () => {
  it("reads a list of features, preferring in-unit laundry over the building's laundry room", () => {
    // As Green Street Realty lists them.
    const page = "- On-Site Laundry\n- On-Site Parking\n- Pet Friendly\n- Fully Furnished\n\n## Amenities\n\nDishwasher\n\nWasher/dryer in unit";
    expect(findAmenities(page)).toEqual(["in-unit-laundry", "parking", "furnished"]);
  });

  it("reads them however a landlord words them", () => {
    // MHM's list, and Seven07's and University Group's descriptions.
    expect(findAmenities("- In-Unit Washer & Dryer\n- Fully Furnished Apartments\n- Reserved Covered Parking Available")).toEqual(["in-unit-laundry", "parking", "furnished"]);
    expect(findAmenities("Each apartment comes with a flat-screen TV, stainless steel appliances, and in-unit washer and dryer.")).toEqual(["in-unit-laundry"]);
    expect(findAmenities("All units are fully furnished and have a full size washer and dryer.")).toEqual(["in-unit-laundry", "furnished"]);
    expect(findAmenities("Fitness center, a rooftop pool, and 24-hour study lounges.")).toEqual(["gym", "pool", "study"]);
  });

  it("isn't fooled by look-alike words", () => {
    expect(findAmenities("Coin-operated laundry room in the basement. Unfurnished.")).toEqual(["shared-laundry"]);
    expect(findAmenities("Coin-operated washers and dryers in the laundry room.")).toEqual(["shared-laundry"]);
    expect(findAmenities("No parking available. Game room with a pool table.")).toEqual([]);
    expect(findAmenities("Close to the carpool lot and the gymnasium-free quiet side of campus.")).toEqual([]);
  });

  it("keeps only known amenities read back from the data file, in order", () => {
    expect(cleanAmenities(["parking", "jacuzzi", "in-unit-laundry", "parking"])).toEqual(["in-unit-laundry", "parking"]);
    expect(cleanAmenities("parking")).toEqual([]);
    expect(amenityLabels(["in-unit-laundry", "study"])).toEqual(["In-unit laundry", "Study rooms"]);
  });
});

function building(name: string, amenities?: string[]): BuildingWithDetails {
  return {
    id: name.toLowerCase(),
    name,
    addressOnly: false,
    address: "707 S 4th St",
    latitude: MAIN_QUAD.latitude,
    longitude: MAIN_QUAD.longitude,
    website: null,
    landlord: null,
    floors: null,
    details: {},
    listing: {
      landlord: "Test",
      url: "https://example.com",
      checkedOn: "2026-11-22",
      floorPlans: cleanFloorPlans([{ bedrooms: 2, rentPerBedMin: 900 }]),
      ...(amenities ? { amenities: cleanAmenities(amenities) } : {}),
    },
  };
}

const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };

describe("amenities in an apartment's panel", () => {
  it("shows its amenities as tags", () => {
    const panel = buildBuildingDetails(building("Seven07", ["in-unit-laundry", "furnished", "gym"]), actions);
    expect([...panel.querySelectorAll(".building-details__amenities li")].map((tag) => tag.textContent)).toEqual(["In-unit laundry", "Furnished", "Gym"]);
  });

  it("shows nothing when the landlord's page doesn't say", () => {
    expect(buildBuildingDetails(building("Mystery"), actions).querySelector(".building-details__amenities")).toBeNull();
  });
});

describe("amenities in Compare", () => {
  beforeEach(() => {
    document.body.innerHTML = `<select id="compare-sort"><option value="added">Order added</option></select><p id="compare-fit-note" hidden></p><table id="comparison-table"></table>`;
    const buildings = [building("Plain", ["parking"]), building("Seven07", ["in-unit-laundry", "furnished", "gym"]), building("Mystery")];
    const table = new ComparisonTable(document.querySelector("#comparison-table")!, document.querySelector("#compare-sort")!, {
      onSelect: () => {},
      onRemove: () => {},
      onChooseNeeds: () => {},
      buildingFor: (id) => buildings.find((each) => each.id === id),
    });
    table.showApartments(buildings.map((each) => savedBuildingToApartment(each)));
  });
  const headers = () => [...document.querySelectorAll("#comparison-table thead th")].map((header) => header.textContent);
  const column = () => headers().findIndex((header) => header?.startsWith("Amenities"));
  const cells = () => [...document.querySelectorAll("#comparison-table tbody tr")].map((row) => row.querySelectorAll("td")[column()].textContent);

  it("has an Amenities column, with a dash where the landlord doesn't say", () => {
    expect(column()).toBeGreaterThan(0);
    expect(cells()).toEqual(["Parking", "In-unit laundry, Furnished, Gym", "—"]);
  });

  it("sorts by how many amenities each has", () => {
    document.querySelectorAll("#comparison-table thead th")[column()].querySelector("button")!.click();
    document.querySelectorAll("#comparison-table thead th")[column()].querySelector("button")!.click();
    const names = [...document.querySelectorAll("#comparison-table tbody tr")].map((row) => row.querySelector("td")!.firstChild!.textContent);
    expect(names).toEqual(["Seven07", "Plain", "Mystery"]);
  });
});
