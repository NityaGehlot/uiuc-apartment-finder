import { estimatedWalkingMinutes, type LatLng, WALKING_METERS_PER_MINUTE } from "./distance.ts";
import type { MeasuredWalk } from "./walkingRoutes.ts";

/**
 * Walking times along real sidewalks and streets, once the directions service has measured them, and
 * the straight-line estimate (marked "≈") until then. Everything that shows a walk to the Main Quad or
 * to a class reads from here, so the whole app agrees.
 */

/** Meters along streets, by "from|to" with coordinates rounded to about a meter. */
const measured = new Map<string, number>();
/** The door each measured walk ends at, by the same "from|to" keys. */
const entrances = new Map<string, LatLng>();
const listeners: (() => void)[] = [];

const placeKey = (place: LatLng) => `${place.latitude.toFixed(5)},${place.longitude.toFixed(5)}`;
const walkKey = (from: LatLng, to: LatLng) => `${placeKey(from)}|${placeKey(to)}`;

export interface WalkInfo {
  minutes: number;
  /** Meters along streets, or null while only the estimate is known. */
  meters: number | null;
  estimate: boolean;
}

/** The walk between two places: along streets at a 3 mph pace (like Google Maps) when known, else the estimate. */
export function walkInfo(from: LatLng, to: LatLng): WalkInfo {
  const meters = measured.get(walkKey(from, to));
  if (meters === undefined) {
    return { minutes: estimatedWalkingMinutes(from, to), meters: null, estimate: true };
  }
  return { minutes: Math.round(meters / WALKING_METERS_PER_MINUTE), meters, estimate: false };
}

export function walkingMinutes(from: LatLng, to: LatLng): number {
  return walkInfo(from, to).minutes;
}

/** "20 min", or "≈ 18 min" while it's still the straight-line estimate. */
export function formatWalk(from: LatLng, to: LatLng): string {
  const { minutes, estimate } = walkInfo(from, to);
  return `${estimate ? "≈ " : ""}${minutes} min`;
}

/** The average walk to a person's classes, e.g. "20 min", with "≈" if any part is still an estimate; null without classes. */
export function formatAverageWalk(place: LatLng, destinations: LatLng[]): string | null {
  if (destinations.length === 0) {
    return null;
  }
  const walks = destinations.map((destination) => walkInfo(place, destination));
  const average = Math.round(walks.reduce((sum, walk) => sum + walk.minutes, 0) / walks.length);
  return `${walks.some((walk) => walk.estimate) ? "≈ " : ""}${average} min`;
}

/** Records walks along streets (from public/data/walk-times) and tells the app to redraw. */
export function rememberWalks(walks: MeasuredWalk[]): void {
  if (walks.length === 0) {
    return;
  }
  for (const walk of walks) {
    measured.set(walkKey(walk.from, walk.to), Math.round(walk.meters));
    if (walk.entrance) {
      entrances.set(walkKey(walk.from, walk.to), walk.entrance);
    }
  }
  for (const listener of listeners) {
    listener();
  }
}

/** The door the walk from a place to a building ends at, so a drawn route goes there too; null if unknown. */
export function entranceFor(from: LatLng, to: LatLng): LatLng | null {
  return entrances.get(walkKey(from, to)) ?? null;
}

export function onWalkTimesChange(listener: () => void): void {
  listeners.push(listener);
}

/** Clears every known walk (and listener), for tests. */
export function forgetWalkTimes(): void {
  measured.clear();
  entrances.clear();
  listeners.length = 0;
}
