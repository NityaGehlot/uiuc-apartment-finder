/**
 * Where you can walk into each campus building, from OpenStreetMap: its doors (nodes tagged
 * "entrance" on the building's outline), or, when nobody has mapped any, the corners of its outline,
 * since you can walk up to any side. Walks to classes end at whichever is closest, not at the
 * building's middle, which can be on the far side from the way in.
 */
import { type LatLng, straightLineMeters } from "../src/distance.ts";
import type { OverpassElement } from "./overpass.ts";

/** [latitude, longitude], as saved for the app. */
export type Point = [number, number];

export interface BuildingEntrances {
  /** Doors people can walk in; empty when none are mapped. */
  doors: Point[];
  /** The outline's corners (at most MAX_OUTLINE_POINTS), for buildings with no doors mapped. */
  outline: Point[];
}

/** Enough corners to reach any side of a building, few enough that walking to them all stays quick. */
export const MAX_OUTLINE_POINTS = 40;

/**
 * How far an OpenStreetMap building's middle can be from our building's point and still be the same
 * one: names like "Building 2" or "Culver's" repeat across town.
 */
const SAME_BUILDING_METERS = 150;

/** Doors you can't use to get in: exit-only, emergency, service, or private ones. */
const NOT_A_WAY_IN = /^(exit|emergency|service|no)$/;
const PRIVATE = /^(private|no)$/;

function isWayIn(tags: Partial<Record<string, string>>): boolean {
  return Boolean(tags.entrance) && !NOT_A_WAY_IN.test(tags.entrance!) && !PRIVATE.test(tags.access ?? "");
}

/** Every `step`-th corner, so a curvy outline with hundreds of points stays short. */
function sample(points: Point[]): Point[] {
  const step = Math.ceil(points.length / MAX_OUTLINE_POINTS);
  return points.filter((_, index) => index % step === 0);
}

/**
 * The doors and outline of each wanted building, from an Overpass answer with the buildings (ways and
 * relations, with geometry), the ways that make up those relations, and the entrance points. Only an
 * OpenStreetMap building at the wanted building's location counts, not another one with the same name.
 */
export function buildingEntrances(elements: OverpassElement[], wantedBuildings: ({ name: string } & LatLng)[]): Record<string, BuildingEntrances> {
  const wanted = new Map(wantedBuildings.map((building) => [building.name, building]));
  const doorsById = new Map<number, Point>();
  const waysById = new Map<number, number[]>();
  for (const element of elements) {
    if (element.type === "node" && element.tags && isWayIn(element.tags) && element.id !== undefined) {
      doorsById.set(element.id, [element.lat!, element.lon!]);
    }
    if (element.type === "way" && element.id !== undefined && element.nodes) {
      waysById.set(element.id, element.nodes);
    }
  }

  const result: Record<string, BuildingEntrances> = {};
  for (const element of elements) {
    const name = element.tags?.name;
    if (!name || !wanted.has(name) || !element.tags?.building) {
      continue;
    }
    // A relation's outline is its member ways; a plain building is one way.
    const parts =
      element.type === "relation"
        ? (element.members ?? []).filter((member) => member.type === "way").map((member) => ({ nodes: waysById.get(member.ref) ?? [], geometry: member.geometry ?? [] }))
        : [{ nodes: element.nodes ?? [], geometry: element.geometry ?? [] }];
    const points = parts.flatMap((part) => part.geometry);
    const middle = {
      latitude: points.reduce((sum, point) => sum + point.lat, 0) / points.length,
      longitude: points.reduce((sum, point) => sum + point.lon, 0) / points.length,
    };
    if (points.length === 0 || straightLineMeters(middle, wanted.get(name)!) > SAME_BUILDING_METERS) {
      continue; // Another building with the same name somewhere else.
    }
    const entry = (result[name] ??= { doors: [], outline: [] });
    for (const part of parts) {
      for (const node of part.nodes) {
        const door = doorsById.get(node);
        if (door && !entry.doors.some(([lat, lon]) => lat === door[0] && lon === door[1])) {
          entry.doors.push(door);
        }
      }
      // Outlines end where they start; the repeated first corner adds nothing.
      const corners = part.geometry.map((point): Point => [point.lat, point.lon]);
      const closed = corners.length > 1 && corners[0][0] === corners.at(-1)![0] && corners[0][1] === corners.at(-1)![1];
      entry.outline.push(...(closed ? corners.slice(0, -1) : corners));
    }
    entry.outline = sample(entry.outline);
  }
  return result;
}
