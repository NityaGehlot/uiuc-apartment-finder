import { describe, expect, it } from "vitest";
import { rentPerPerson } from "../src/apartment.ts";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { cleanFloorPlans } from "../src/listings.ts";
import { savedBuildingToApartment, savedBuildingViews, savedDocumentId, sortSavedViews, storedFields, toSavedBuilding } from "../src/savedBuildings.ts";

const building = (id: string, name: string): BuildingWithDetails => ({
  id,
  name,
  addressOnly: false,
  address: `${name} address`,
  latitude: 40.11,
  longitude: -88.23,
  website: null,
  landlord: "JSM Living",
  floors: null,
  details: {},
});

describe("savedDocumentId", () => {
  it("turns any building id into a safe document id, and back", () => {
    const id = "the den|1007 west university avenue/2";
    expect(savedDocumentId(id)).not.toContain("/");
    expect(decodeURIComponent(savedDocumentId(id))).toBe(id);
  });
});

describe("savedBuildingViews", () => {
  const seven07 = building("seven07|707 south fourth street", "Seven07");
  const here = building("here champaign|308 east green street", "HERE Champaign");
  const onMap = new Map([[seven07.id, seven07], [here.id, here]]);

  it("lists saves in the order they were made, each paired with its building on the map", () => {
    const views = savedBuildingViews([toSavedBuilding(seven07, 1000), toSavedBuilding(here, 2000)], onMap);
    expect(views.map((view) => view.name)).toEqual(["Seven07", "HERE Champaign"]);
    expect(views[0].building).toBe(seven07);
  });

  it("keeps a saved building's name and address even if it's no longer on the map", () => {
    const gone = toSavedBuilding(building("old|1 main st", "Old Building"), 500);
    const [view] = savedBuildingViews([gone], onMap);
    expect(view).toMatchObject({ name: "Old Building", address: "Old Building address", building: null });
  });
});

describe("savedBuildingToApartment", () => {
  const building: BuildingWithDetails = {
    id: "1007 s locust st",
    name: "1007 S Locust St",
    addressOnly: true,
    address: "1007 South Locust Street, Champaign",
    latitude: 40.1,
    longitude: -88.24,
    website: "https://www.greenstrealty.com/properties/profile/1007-s-locust-st",
    landlord: "Green Street Realty",
    floors: null,
    details: {},
    listing: {
      landlord: "Green Street Realty",
      url: "https://www.greenstrealty.com/properties/profile/1007-s-locust-st",
      checkedOn: "2026-10-30",
      floorPlans: cleanFloorPlans([
        { name: "2 Bedroom", bedrooms: 2, bathrooms: 1, rentPerBedMin: 707.5, available: "August 2027" },
        { name: "4 Bedroom", bedrooms: 4, bathrooms: 2, rentPerBedMin: 600, rentPerBedMax: 700, available: "Leased" },
      ]),
    },
  };

  it("shows one row with the cheapest open price and ranges across floor plans", () => {
    const row = savedBuildingToApartment(building);
    expect(row).toMatchObject({ savedBuildingId: building.id, title: "1007 S Locust St", source: "Green Street Realty", monthlyRent: 707.5, available: "August 2027" });
    expect(row.labels).toMatchObject({ listedRent: "From $708/bed", bedrooms: "2–4", bathrooms: "1–2" });
    expect(rentPerPerson(row)).toBe(707.5);
  });

  it("shows a building with no floor plans as unknown, not zero", () => {
    const row = savedBuildingToApartment({ ...building, listing: undefined });
    expect(row).toMatchObject({ monthlyRent: null, bedrooms: null, squareFeet: null, available: "" });
    expect(rentPerPerson(row)).toBeNull();
  });

  it("says Leased when every floor plan is taken", () => {
    const allLeased = { ...building.listing!, floorPlans: building.listing!.floorPlans.filter((plan) => plan.available === "Leased") };
    expect(savedBuildingToApartment({ ...building, listing: allLeased }).available).toBe("Leased");
    // A page that says nothing about availability isn't saying it's leased (as with Seven07 and Illini Tower).
    const silent = { ...building.listing!, floorPlans: building.listing!.floorPlans.map((plan) => ({ ...plan, available: null })) };
    expect(savedBuildingToApartment({ ...building, listing: silent }).available).toBe("");
  });
});

describe("storedFields", () => {
  it("leaves out the map building a Saved list entry carries, so Undo passes the database rules", () => {
    const saved = toSavedBuilding(building("a", "Seven07"), 1000);
    const [listEntry] = savedBuildingViews([saved], new Map([["a", building("a", "Seven07")]]));
    expect(listEntry.building).not.toBeNull();
    expect(storedFields(listEntry)).toEqual(saved);
  });
});

describe("sortSavedViews", () => {
  const priced = (id: string, name: string, rent: number): BuildingWithDetails => ({ ...building(id, name), details: { rentPerPersonFrom: rent } });
  const buildings = [priced("a", "Zebra", 900), building("b", "Apple"), priced("c", "Mango", 700)];
  const views = savedBuildingViews(
    buildings.map((entry, index) => toSavedBuilding(entry, index)),
    new Map(buildings.map((entry) => [entry.id, entry])),
  );
  const names = (sort: Parameters<typeof sortSavedViews>[1]) => sortSavedViews(views, sort, []).map((view) => view.name);

  it("starts in the order things were saved", () => {
    expect(names("added")).toEqual(["Zebra", "Apple", "Mango"]);
  });

  it("can show newest first or by name", () => {
    expect(names("newest")).toEqual(["Mango", "Apple", "Zebra"]);
    expect(names("name")).toEqual(["Apple", "Mango", "Zebra"]);
  });

  it("sorts by rent with unknown rents last", () => {
    expect(names("rent")).toEqual(["Mango", "Zebra", "Apple"]);
  });
});
