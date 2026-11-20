// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { MAIN_QUAD } from "../src/distance.ts";
import { applyPlacePhotos, type NearbyPlace, PLACE_CATEGORIES, placePhotoKey, placesToPhotograph } from "../src/nearbyPlaces.ts";
import { buildPlaceDetails } from "../src/placeDetails.ts";

const coffee: NearbyPlace = { category: "coffee", name: "Espresso Royale", latitude: 40.11, longitude: -88.23 };
const busStop: NearbyPlace = { category: "bus", name: "Green & Fourth", latitude: 40.1101, longitude: -88.2301 };
const photo = { imageId: "123", year: 2024, creator: "alex" };
const origin = { name: "Seven07", latitude: MAIN_QUAD.latitude, longitude: MAIN_QUAD.longitude };

describe("photos of nearby places", () => {
  it("are matched to a place by its kind, name, and spot, since places have no id of their own", () => {
    expect(placePhotoKey(coffee)).toBe("coffee|Espresso Royale|40.11000,-88.23000");
  });

  it("are looked for at every kind of place but bus stops", () => {
    expect(placesToPhotograph([coffee, busStop], {})).toEqual([coffee]);
  });

  it("aren't looked for again for a place that already has one", () => {
    const park: NearbyPlace = { ...coffee, category: "park", name: "Scott Park" };
    expect(placesToPhotograph([coffee, park, busStop], { [placePhotoKey(coffee)]: photo })).toEqual([park]);
  });

  it("are never attached to a bus stop", () => {
    const [stop] = applyPlacePhotos([busStop], { [placePhotoKey(busStop)]: photo });
    expect(stop.photo).toBeUndefined();
  });

  it("are attached to the places they belong to", () => {
    const [withPhoto, without] = applyPlacePhotos([coffee, busStop], { [placePhotoKey(coffee)]: photo });
    expect(withPhoto.photo).toEqual(photo);
    expect(without.photo).toBeUndefined();
  });
});

describe("a nearby place's card", () => {
  const picture = (card: HTMLElement) => card.querySelector<HTMLElement>(".place-details__picture");

  it("shows its street-level photo at the top, with the credit its license asks for", () => {
    // A photo address that never arrives, so the photo stays in place and nothing goes out to the internet.
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    const card = buildPlaceDetails({ ...coffee, photo: { ...photo, imageId: "waiting" } }, origin, () => {});
    vi.unstubAllGlobals();
    const figure = card.querySelector(".building-details__photo")!;
    expect(card.querySelector(".place-details__back")!.nextElementSibling).toBe(figure);
    expect(figure.querySelector("figcaption")!.textContent).toBe("Photo by alex via Mapillary, 2024 (CC BY-SA)");
    expect(picture(card)).toBeNull();
  });

  it("shows a picture of its kind instead when the photo can't load", async () => {
    // Mapillary says no, standing in for a photo that's gone or a connection that's down.
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    try {
      const card = buildPlaceDetails({ ...coffee, photo: { ...photo, imageId: "gone" } }, origin, () => {});
      await vi.waitFor(() => expect(picture(card)!.dataset.category).toBe("coffee"));
      expect(card.querySelector(".building-details__photo")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows no photo or picture for a bus stop, just its details", () => {
    const card = buildPlaceDetails({ ...busStop, photo }, origin, () => {});
    expect(card.querySelector(".building-details__photo, .place-details__picture")).toBeNull();
    expect(card.querySelector(".place-details__back")!.nextElementSibling!.className).toBe("apartment-details");
  });

  it("shows a picture of its kind when it has no photo, for every kind of place but bus stops", () => {
    for (const { id } of PLACE_CATEGORIES.filter((category) => category.id !== "bus")) {
      const card = buildPlaceDetails({ ...coffee, category: id }, origin, () => {});
      expect(picture(card)!.dataset.category).toBe(id);
      expect(picture(card)!.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
      expect(card.querySelector(".place-details__back")!.nextElementSibling).toBe(picture(card));
    }
  });
});
