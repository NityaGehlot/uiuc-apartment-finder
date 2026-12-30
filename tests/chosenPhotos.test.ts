// @vitest-environment happy-dom
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { buildPhoto } from "../src/buildingDetails.ts";
import { applyBuildingPhotos, type BuildingPhoto, type ChosenPhoto, loadPhotoAddress, photoCredit, photoPageUrl, photoSource } from "../src/buildingPhoto.ts";

const chosen: ChosenPhoto = {
  file: "hub.jpg",
  source: "Mapillary",
  page: "https://www.mapillary.com/app/?pKey=1",
  creator: "someone",
  year: 2023,
  changes: "cropped",
  license: "CC BY-SA 4.0",
};
const found: BuildingPhoto = { imageId: "9", year: 2025, creator: "other" };

const readData = <T>(name: string) => JSON.parse(readFileSync(`public/data/${name}`, "utf8")) as T;
const chosenPhotos = readData<{ photos: Record<string, ChosenPhoto> }>("chosen-photos.json").photos;

afterEach(() => vi.unstubAllGlobals());

describe("photos Nitya chose", () => {
  it("shows a chosen photo instead of one found automatically", () => {
    const [building] = applyBuildingPhotos([{ id: "a", details: {} }], { a: found }, { a: chosen });
    expect(building.photo).toEqual(chosen);
  });

  it("still hides a photo marked as bad", () => {
    const [building] = applyBuildingPhotos([{ id: "a", details: { hidePhoto: true } }], {}, { a: chosen });
    expect(building.photo).toBeUndefined();
  });

  it("loads from the app itself, without asking Mapillary", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await loadPhotoAddress(chosen)).toBe("/photos/hub.jpg");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("credits the person, the site, and what was changed, and links to the original", () => {
    expect(photoCredit(chosen)).toBe("Photo by someone via Mapillary, 2023, cropped");
    expect(photoCredit({ ...chosen, source: "Wikimedia Commons" })).toBe("Photo by someone via Wikimedia Commons, 2023, cropped");
    expect(photoPageUrl(chosen)).toBe(chosen.page);
    expect(photoSource(chosen)).toBe("Mapillary");
    expect(photoSource(found)).toBe("Mapillary");
  });

  it("shows the photo's own license beside the credit", () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no network in tests")));
    const figure = buildPhoto({ ...chosen, license: "CC BY-SA 3.0" }, "Hub");
    expect(figure.querySelector("figcaption")?.textContent).toBe("Photo by someone via Mapillary, 2023, cropped (CC BY-SA 3.0)");
    expect(buildPhoto(found, "Other").querySelector("figcaption")?.textContent).toBe("Photo by other via Mapillary, 2025 (CC BY-SA)");
  });
});

describe("the chosen photo files", () => {
  const { buildings } = readData<{ buildings: ApartmentBuilding[] }>("apartment-buildings.json");
  const ids = new Set(buildings.map(({ id }) => id));
  const credits = readFileSync("public/photos/CREDITS.md", "utf8");

  it("covers the 12 buildings Nitya approved", () => {
    const names = buildings.filter(({ id }) => id in chosenPhotos).map(({ name }) => name);
    expect(names).toHaveLength(12);
    expect(names).toEqual(expect.arrayContaining(["Hub Champaign Daniel", "Skyline Tower", "The Tower at Third", "Smile Student Living", "The Georgian", "Urbana Commons"]));
  });

  it.each(Object.entries(chosenPhotos))("%s has a real building, a picture, and a full credit", (id, photo) => {
    expect(ids.has(id)).toBe(true);
    expect(existsSync(`public/photos/${photo.file}`)).toBe(true);
    // A JPEG starts with these bytes; a saved error page would not.
    expect([...readFileSync(`public/photos/${photo.file}`).subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(photo.creator).toBeTruthy();
    expect(photo.year).toBeGreaterThan(2000);
    expect(photo.page).toMatch(/^https:\/\/(www\.mapillary\.com|commons\.wikimedia\.org)\//);
    expect(photo.license).toMatch(/^CC BY-SA [34]\.0$/);
    expect(credits).toContain(`\`${photo.file}\``);
    expect(credits).toContain(photo.page);
  });

  it("uses each picture for only one building", () => {
    const files = Object.values(chosenPhotos).map(({ file }) => file);
    expect(new Set(files).size).toBe(files.length);
  });
});
