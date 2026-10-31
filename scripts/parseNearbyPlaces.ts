import type { NearbyPlace, PlaceCategory } from "../src/nearbyPlaces.ts";
import type { OverpassElement, OverpassResponse } from "./overpass.ts";

const CATEGORY_BY_TAG: Record<string, PlaceCategory> = {
  "highway=bus_stop": "bus",
  "shop=supermarket": "grocery",
  "shop=grocery": "grocery",
  "shop=greengrocer": "grocery",
  "amenity=restaurant": "restaurant",
  "amenity=fast_food": "restaurant",
  "amenity=cafe": "coffee",
  "amenity=pharmacy": "pharmacy",
  "shop=chemist": "pharmacy",
  "leisure=fitness_centre": "gym",
  "shop=laundry": "laundry",
  "amenity=library": "library",
  "leisure=park": "park",
};

function categoryOf(tags: Partial<Record<string, string>>): PlaceCategory | null {
  for (const [key, value] of Object.entries(tags)) {
    const category = CATEGORY_BY_TAG[`${key}=${value}`];
    if (category) {
      return category;
    }
  }
  return null;
}

function toPlace({ tags, center, lat, lon }: OverpassElement): NearbyPlace | null {
  const category = tags && categoryOf(tags);
  const latitude = center?.lat ?? lat;
  const longitude = center?.lon ?? lon;
  // A place with no name can't be listed, and "the closest pharmacy" isn't much use unnamed.
  if (!category || !tags?.name || latitude === undefined || longitude === undefined) {
    return null;
  }
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const details = {
    address: street || undefined,
    website: tags.website ?? tags["contact:website"],
    phone: tags.phone ?? tags["contact:phone"],
    hours: tags.opening_hours,
  };
  return { category, name: tags.name, latitude, longitude, ...details };
}

/** Turns OpenStreetMap results into named places, one per kind, name, and spot. */
export function parseNearbyPlaces(response: OverpassResponse): NearbyPlace[] {
  const unique = new Map<string, NearbyPlace>();
  for (const element of response.elements) {
    const place = toPlace(element);
    if (place) {
      unique.set(`${place.category}|${place.name}|${place.latitude.toFixed(4)}|${place.longitude.toFixed(4)}`, place);
    }
  }
  return [...unique.values()];
}
