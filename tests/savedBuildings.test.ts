import { describe, expect, it } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { savedBuildingViews, savedDocumentId, toSavedBuilding } from "../src/savedBuildings.ts";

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

  it("lists the newest saves first, each paired with its building on the map", () => {
    const views = savedBuildingViews([toSavedBuilding(seven07, 1000), toSavedBuilding(here, 2000)], onMap);
    expect(views.map((view) => view.name)).toEqual(["HERE Champaign", "Seven07"]);
    expect(views[0].building).toBe(here);
  });

  it("keeps a saved building's name and address even if it's no longer on the map", () => {
    const gone = toSavedBuilding(building("old|1 main st", "Old Building"), 500);
    const [view] = savedBuildingViews([gone], onMap);
    expect(view).toMatchObject({ name: "Old Building", address: "Old Building address", building: null });
  });
});

describe("savedListError", async () => {
  const { savedListError } = await import("../src/savedBuildingsPanel.ts");

  it("tells a security-rules problem apart from a connection problem", () => {
    expect(savedListError("permission-denied")).toMatch(/security rules/);
    expect(savedListError("unavailable")).toMatch(/internet connection/);
    expect(savedListError(undefined)).toMatch(/Reload the page/);
  });
});
