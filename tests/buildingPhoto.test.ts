import { describe, expect, it } from "vitest";
import { degreesOffTarget, type NearbyPhoto, pickBestPhoto } from "../scripts/photoPicker.ts";
import { applyBuildingPhotos, photoCredit } from "../src/buildingPhoto.ts";

const building = { latitude: 40.11, longitude: -88.23 };
/** A photo about 40 meters due south of the building, aimed north at it unless told otherwise. */
const photo = (overrides: Partial<NearbyPhoto> = {}): NearbyPhoto => ({
  id: "1",
  latitude: 40.10964,
  longitude: -88.23,
  capturedAt: Date.UTC(2025, 5, 1),
  compassAngle: 0,
  isPanorama: false,
  creator: "someone",
  ...overrides,
});

describe("pickBestPhoto", () => {
  it("measures how far a camera points from the building", () => {
    expect(degreesOffTarget(photo({ compassAngle: 350 }), building)).toBeCloseTo(10, 0);
  });

  it("skips photos aimed away, panoramas, and photos too far or too close", () => {
    expect(pickBestPhoto([photo({ compassAngle: 180 })], building)).toBeNull();
    expect(pickBestPhoto([photo({ isPanorama: true })], building)).toBeNull();
    expect(pickBestPhoto([photo({ latitude: 40.1 })], building)).toBeNull();
    expect(pickBestPhoto([photo({ latitude: 40.11 })], building)).toBeNull();
  });

  it("prefers newer photos, then the ones aimed most directly", () => {
    const older = photo({ id: "older", capturedAt: Date.UTC(2019, 0, 1) });
    const newerOffAngle = photo({ id: "newer", compassAngle: 30 });
    const newerDirect = photo({ id: "direct" });
    expect(pickBestPhoto([older, newerOffAngle, newerDirect], building)?.id).toBe("direct");
  });
});

describe("building photos in the app", () => {
  const photos = { a: { imageId: "1", year: 2025, creator: "someone" } };

  it("attaches photos, except ones a person hid", () => {
    const [shown, hidden, none] = applyBuildingPhotos(
      [{ id: "a", details: {} }, { id: "a", details: { hidePhoto: true } }, { id: "b", details: {} }],
      photos,
    );
    expect(shown.photo).toEqual(photos.a);
    expect(hidden.photo).toBeUndefined();
    expect(none.photo).toBeUndefined();
  });

  it("credits the photographer", () => {
    expect(photoCredit(photos.a)).toBe("Photo by someone via Mapillary, 2025");
    expect(photoCredit({ ...photos.a, creator: null })).toBe("Photo via Mapillary, 2025");
  });
});
