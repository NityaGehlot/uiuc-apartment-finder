import type { BuildingDetails } from "./apartmentBuilding.ts";

/** A street-level photo of a building, chosen by `npm run fetch-photos` (public/data/building-photos.json). */
export interface BuildingPhoto {
  imageId: string;
  year: number;
  /** The Mapillary username to credit, which the photo's license requires. */
  creator: string | null;
}

/** Attaches each building's photo, unless a person marked it as a bad photo in building-details.json. */
export function applyBuildingPhotos<T extends { id: string; details: BuildingDetails }>(
  buildings: T[],
  photos: Record<string, BuildingPhoto>,
): (T & { photo?: BuildingPhoto })[] {
  return buildings.map((building) => {
    const photo = photos[building.id];
    return photo && !building.details.hidePhoto ? { ...building, photo } : building;
  });
}

export function photoCredit(photo: BuildingPhoto): string {
  return `Photo${photo.creator ? ` by ${photo.creator}` : ""} via Mapillary, ${photo.year}`;
}

export function photoPageUrl(photo: BuildingPhoto): string {
  return `https://www.mapillary.com/app/?pKey=${encodeURIComponent(photo.imageId)}`;
}

const photoAddresses = new Map<string, Promise<string | null>>();

/** Asks Mapillary where a photo's image is (those addresses expire, so they can't be saved); null if it can't say. */
export function loadPhotoAddress(photo: BuildingPhoto): Promise<string | null> {
  let address = photoAddresses.get(photo.imageId);
  if (!address) {
    address = requestPhotoAddress(photo);
    photoAddresses.set(photo.imageId, address);
  }
  return address;
}

async function requestPhotoAddress(photo: BuildingPhoto): Promise<string | null> {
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
