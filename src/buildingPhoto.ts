import type { BuildingDetails } from "./apartmentBuilding.ts";

/** A Mapillary photo found by `npm run fetch-photos` (public/data/building-photos.json) and loaded from Mapillary. */
export interface FoundPhoto {
  imageId: string;
  year: number;
  /** The Mapillary username to credit, which the photo's license requires. */
  creator: string | null;
}

/** A photo Nitya picked, kept in public/photos and listed in public/data/chosen-photos.json, which no script overwrites. */
export interface ChosenPhoto {
  file: string;
  source: "Mapillary" | "Wikimedia Commons";
  /** The original photo's page, which the credit links to. */
  page: string;
  creator: string;
  year: number;
  /** What was done to the original, which its license asks to be stated. */
  changes: string;
  license: string;
}

export type BuildingPhoto = FoundPhoto | ChosenPhoto;

const isChosen = (photo: BuildingPhoto): photo is ChosenPhoto => "file" in photo;

/** Attaches each building's photo, a chosen one before a found one, unless a person marked it as a bad photo in building-details.json. */
export function applyBuildingPhotos<T extends { id: string; details: BuildingDetails }>(
  buildings: T[],
  found: Record<string, BuildingPhoto>,
  chosen: Record<string, ChosenPhoto> = {},
): (T & { photo?: BuildingPhoto })[] {
  return buildings.map((building) => {
    const photo = chosen[building.id] ?? found[building.id];
    return photo && !building.details.hidePhoto ? { ...building, photo } : building;
  });
}

export function photoCredit(photo: BuildingPhoto): string {
  const changes = isChosen(photo) ? `, ${photo.changes}` : "";
  return `Photo${photo.creator ? ` by ${photo.creator}` : ""} via ${photoSource(photo)}, ${photo.year}${changes}`;
}

export function photoSource(photo: BuildingPhoto): string {
  return isChosen(photo) ? photo.source : "Mapillary";
}

export function photoLicense(photo: BuildingPhoto): string {
  return isChosen(photo) ? photo.license : "CC BY-SA";
}

export function photoPageUrl(photo: BuildingPhoto): string {
  return isChosen(photo) ? photo.page : `https://www.mapillary.com/app/?pKey=${encodeURIComponent(photo.imageId)}`;
}

const photoAddresses = new Map<string, Promise<string | null>>();

/**
 * Where a photo's image is: in the app itself for a chosen one. For the others it asks Mapillary (those
 * addresses expire, so they can't be saved), and is null if Mapillary can't say.
 */
export function loadPhotoAddress(photo: BuildingPhoto): Promise<string | null> {
  if (isChosen(photo)) {
    return Promise.resolve(`${import.meta.env.BASE_URL}photos/${photo.file}`);
  }
  let address = photoAddresses.get(photo.imageId);
  if (!address) {
    address = requestPhotoAddress(photo);
    photoAddresses.set(photo.imageId, address);
  }
  return address;
}

async function requestPhotoAddress(photo: FoundPhoto): Promise<string | null> {
  const token = import.meta.env.MAPILLARY_TOKEN as string | undefined;
  if (!token || token.startsWith("paste")) {
    return null;
  }
  try {
    const url = `https://graph.mapillary.com/${encodeURIComponent(photo.imageId)}?fields=thumb_1024_url&access_token=${encodeURIComponent(token)}`;
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }
    return ((await response.json()) as { thumb_1024_url?: string }).thumb_1024_url ?? null;
  } catch {
    return null;
  }
}
