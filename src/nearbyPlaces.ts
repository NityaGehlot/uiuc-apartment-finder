import type { BuildingPhoto } from "./buildingPhoto.ts";
import { estimatedWalkingMinutes, type LatLng, straightLineMeters } from "./distance.ts";

/** The kinds of places shown near an apartment; people choose which ones they care about. */
export const PLACE_CATEGORIES = [
  { id: "bus", label: "Bus stop" },
  { id: "grocery", label: "Grocery" },
  { id: "restaurant", label: "Restaurant" },
  { id: "coffee", label: "Coffee" },
  { id: "pharmacy", label: "Pharmacy" },
  { id: "gym", label: "Gym" },
  { id: "laundry", label: "Laundromat" },
  { id: "library", label: "Library" },
  { id: "park", label: "Park" },
] as const;

export type PlaceCategory = (typeof PLACE_CATEGORIES)[number]["id"];

/** A place from OpenStreetMap (public/data/nearby-places.json). */
export interface NearbyPlace extends LatLng {
  category: PlaceCategory;
  name: string;
  address?: string;
  website?: string;
  phone?: string;
  /** As OpenStreetMap writes them, e.g. "Mo-Fr 07:00-20:00". */
  hours?: string;
  /** A street-level photo of it, chosen by `npm run fetch-place-photos` (public/data/place-photos.json). */
  photo?: BuildingPhoto;
}

/** How a place's photo is found again: its kind, name, and spot, since places from OpenStreetMap have no id of their own. */
export function placePhotoKey(place: NearbyPlace): string {
  return `${place.category}|${place.name}|${place.latitude.toFixed(5)},${place.longitude.toFixed(5)}`;
}

/** Bus stops show no picture at all: a street photo of a stop is usually just a pole. */
export function hasPicture(place: NearbyPlace): boolean {
  return place.category !== "bus";
}

/** The places still to look for a photo of: all but bus stops, and not ones that already have a photo. */
export function placesToPhotograph(places: NearbyPlace[], found: Record<string, BuildingPhoto>): NearbyPlace[] {
  return places.filter((place) => hasPicture(place) && !found[placePhotoKey(place)]);
}

export function applyPlacePhotos(places: NearbyPlace[], photos: Record<string, BuildingPhoto>): NearbyPlace[] {
  return places.map((place) => {
    const photo = photos[placePhotoKey(place)];
    return photo && hasPicture(place) ? { ...place, photo } : place;
  });
}

export interface ClosestPlace {
  label: string;
  name: string;
  minutes: number;
  place: NearbyPlace;
}

/** What someone sees before choosing: the essentials for picking where to live. */
const DEFAULT_CATEGORIES: PlaceCategory[] = ["bus", "grocery", "restaurant", "coffee"];
const STORAGE_KEY = "uiuc-apartment-finder:nearby-categories";

/** The closest place of each chosen kind, in the order of PLACE_CATEGORIES; kinds with no places are skipped. */
export function closestPlaces(from: LatLng, places: NearbyPlace[], chosen: PlaceCategory[]): ClosestPlace[] {
  return PLACE_CATEGORIES.filter((category) => chosen.includes(category.id)).flatMap((category) => {
    const ofThisKind = places.filter((place) => place.category === category.id);
    if (ofThisKind.length === 0) {
      return [];
    }
    const closest = ofThisKind.reduce((best, place) => (straightLineMeters(from, place) < straightLineMeters(from, best) ? place : best));
    return [{ label: category.label, name: closest.name, minutes: estimatedWalkingMinutes(from, closest), place: closest }];
  });
}

export function categoryLabel(category: PlaceCategory): string {
  return PLACE_CATEGORIES.find((entry) => entry.id === category)?.label ?? "";
}

/** Which kinds someone chose last time, ignoring anything unknown; the defaults when there's no usable choice. */
export function parseChosenCategories(saved: string | null): PlaceCategory[] {
  try {
    const parsed: unknown = JSON.parse(saved ?? "null");
    if (Array.isArray(parsed)) {
      return PLACE_CATEGORIES.map((category) => category.id).filter((id) => parsed.includes(id));
    }
  } catch {
    // An unreadable saved choice just means the defaults.
  }
  return DEFAULT_CATEGORIES;
}

export function loadChosenCategories(): PlaceCategory[] {
  try {
    return parseChosenCategories(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export function saveChosenCategories(categories: PlaceCategory[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(categories));
  } catch {
    // Not remembering the choice is fine; it still applies until the page reloads.
  }
}
