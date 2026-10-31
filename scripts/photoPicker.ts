import { straightLineMeters, type LatLng } from "../src/distance.ts";

/** A street-level photo from Mapillary near a building. */
export interface NearbyPhoto extends LatLng {
  id: string;
  capturedAt: number;
  /** Which way the camera faced, in degrees from north. */
  compassAngle: number;
  isPanorama: boolean;
  creator: string | null;
}

const MIN_DISTANCE_METERS = 8;
const MAX_DISTANCE_METERS = 90;
/** How far from pointing straight at the building a camera can be and still show it. */
const MAX_DEGREES_OFF_TARGET = 45;

function compassBearing(from: LatLng, to: LatLng): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const longitudeChange = toRadians(to.longitude - from.longitude);
  const y = Math.sin(longitudeChange) * Math.cos(toRadians(to.latitude));
  const x =
    Math.cos(toRadians(from.latitude)) * Math.sin(toRadians(to.latitude)) -
    Math.sin(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.cos(longitudeChange);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function degreesOffTarget(photo: NearbyPhoto, building: LatLng): number {
  const difference = Math.abs(photo.compassAngle - compassBearing(photo, building)) % 360;
  return difference > 180 ? 360 - difference : difference;
}

/**
 * Picks the photo most likely to show a building: not a panorama (they look warped as flat photos),
 * close enough, and aimed at it. Newer photos win, then the ones aimed most directly at the building.
 */
export function pickBestPhoto(photos: NearbyPhoto[], building: LatLng): NearbyPhoto | null {
  const usable = photos.filter((photo) => {
    const meters = straightLineMeters(photo, building);
    return !photo.isPanorama && meters >= MIN_DISTANCE_METERS && meters <= MAX_DISTANCE_METERS && degreesOffTarget(photo, building) <= MAX_DEGREES_OFF_TARGET;
  });
  const year = (photo: NearbyPhoto) => new Date(photo.capturedAt).getFullYear();
  return usable.sort((a, b) => year(b) - year(a) || degreesOffTarget(a, building) - degreesOffTarget(b, building))[0] ?? null;
}
