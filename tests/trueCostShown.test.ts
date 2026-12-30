// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { buildBuildingDetails } from "../src/buildingDetails.ts";
import { ComparisonTable } from "../src/comparisonTable.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { savedBuildingToApartment } from "../src/savedBuildings.ts";
import { NO_ADJUSTMENTS } from "../src/trueCost.ts";

function building(name: string, plans: { bedrooms: number | null; rentPerBedMin: number }[] | null): BuildingWithDetails {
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

// A cheap studio and a pricier 4-bedroom: once the studio's bills are counted, the 4-bedroom is cheaper.
const studio = building("Studio Place", [{ bedrooms: 0, rentPerBedMin: 1000 }]);
const fourBed = building("Seven07", [{ bedrooms: 4, rentPerBedMin: 1085 }]);
const unknown = building("Mystery Place", null);
const actions = { isSaved: () => false, onToggleSave: async () => false, myClasses: () => [], nearbyPlaces: () => [], markPlaces: () => {} };

describe("true monthly cost in an apartment's panel", () => {
  it("sits right under the price, and opens to its breakdown", () => {
    const summary = buildBuildingDetails(fourBed, actions).querySelector(".apartment-details")!;
    // The name and price sit together in the navy band, then the key numbers, then the true cost.
    expect(summary.children[0].className).toBe("apartment-details__hero");
    expect(summary.children[0].lastElementChild!.className).toBe("apartment-details__rent");
    expect(summary.children[1].className).toBe("stat-row");
    expect(summary.children[2].className).toBe("true-cost");
    expect(summary.children[2].querySelector("summary")!.textContent).toBe("From about $1,139/month with utilities");
  });

  it("uses your costs for a saved apartment", () => {
    const panel = buildBuildingDetails(fourBed, { ...actions, costsFor: () => ({ ...NO_ADJUSTMENTS, parking: 60 }) });
    expect(panel.querySelector(".true-cost summary")!.textContent).toBe("From about $1,199/month with your costs");
  });

  it("doesn't add utilities the landlord includes in rent, and says so", () => {
    const allIncluded = { ...fourBed, details: { utilitiesIncluded: ["electric", "gas", "internet", "water"] } } as BuildingWithDetails;
    const cost = buildBuildingDetails(allIncluded, actions).querySelector(".true-cost")!;
    expect(cost.querySelector("summary")!.textContent).toBe("From about $1,085/month with utilities");
    expect(cost.textContent).toContain("Electric: included in rent");
    expect(cost.querySelector(".true-cost__note")!.textContent).toBe("The landlord includes utilities in the rent.");
    const mostIncluded = { ...fourBed, details: { utilitiesIncluded: ["gas", "internet", "water"] } } as BuildingWithDetails;
    expect(buildBuildingDetails(mostIncluded, actions).querySelector(".true-cost summary")!.textContent).toBe("From about $1,100/month with utilities");
    expect(savedBuildingToApartment(allIncluded).trueCost?.total).toBe(1085);
  });

  it("goes by your own costs, once you set them, over what the landlord includes", () => {
    const allIncluded = { ...fourBed, details: { utilitiesIncluded: ["electric", "gas", "internet", "water"] } } as BuildingWithDetails;
    const panel = buildBuildingDetails(allIncluded, { ...actions, costsFor: () => ({ ...NO_ADJUSTMENTS, included: ["water"], parking: 60 }) });
    expect(panel.querySelector(".true-cost summary")!.textContent).toBe("From about $1,179/month with your costs");
  });

  it("isn't shown when we don't know the rent and bedrooms", () => {
    expect(buildBuildingDetails(unknown, actions).querySelector(".true-cost")).toBeNull();
  });
});

describe("true monthly cost in Compare", () => {
  let selected: string[];
  const buildings = [studio, fourBed, unknown];
  beforeEach(() => {
    selected = [];
    document.body.innerHTML = `<select id="compare-sort"><option value="added">Order added</option></select><p id="compare-fit-note" hidden></p><table id="comparison-table"></table>`;
    const table = new ComparisonTable(document.querySelector("#comparison-table")!, document.querySelector("#compare-sort")!, {
      onSelect: (id) => selected.push(id),
      onRemove: () => {},
      onChooseNeeds: () => {},
      buildingFor: (id) => buildings.find((each) => each.id === id),
    });
    table.showApartments(buildings.map((building) => savedBuildingToApartment(building)));
  });
  const labels = () => [...document.querySelectorAll("#comparison-table tbody th")].map((header) => header.textContent);
  const row = () => [...document.querySelectorAll("#comparison-table tbody tr")].find((each) => each.querySelector("th")!.textContent!.startsWith("True monthly"))!;
  const cells = () => [...row().querySelectorAll("td")].map((cell) => cell.querySelector("summary")?.textContent ?? cell.textContent);

  it("has its own row right after Rent / person", () => {
    expect(labels()[labels().indexOf("True monthly / person") - 1]).toBe("Rent / person");
    expect(cells()).toEqual(["$1,155", "$1,139", "—"]);
  });

  it("sorts by it, showing the 4-bedroom is cheaper than the studio once bills are counted", () => {
    row().querySelector<HTMLButtonElement>("th button")!.click();
    const names = [...document.querySelectorAll("#comparison-table .compare-name")].map((name) => name.textContent);
    expect(names).toEqual(["Seven07", "Studio Place", "Mystery Place"]);
  });

  it("uses your costs for a saved apartment", () => {
    const withParking = savedBuildingToApartment(fourBed, { ...NO_ADJUSTMENTS, parking: 60 });
    expect(withParking.trueCost!.total).toBe(1199);
  });

  it("opens its breakdown without also finding the apartment on the map", () => {
    row().querySelector("summary")!.click();
    expect(selected).toEqual([]);
  });
});
