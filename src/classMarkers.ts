import { type LatLng, metersToMiles } from "./distance.ts";
import type { CampusClass } from "./myClasses.ts";
import { walkInfo } from "./walkTimes.ts";

/** One building the person has classes in, and those classes (oldest first), shown as one marker. */
export interface ClassSpot extends LatLng {
  buildingName: string;
  classes: CampusClass[];
}

/** The person's classes grouped by building, so two classes in Siebel share one marker. */
export function classSpots(classes: CampusClass[]): ClassSpot[] {
  const spots = new Map<string, ClassSpot>();
  for (const campusClass of [...classes].sort((a, b) => a.addedAt - b.addedAt)) {
    const spot = spots.get(campusClass.buildingName);
    if (spot) {
      spot.classes.push(campusClass);
    } else {
      spots.set(campusClass.buildingName, {
        buildingName: campusClass.buildingName,
        latitude: campusClass.latitude,
        longitude: campusClass.longitude,
        classes: [campusClass],
      });
    }
  }
  return [...spots.values()];
}

/** A pink tag with the class names, in a color no other pin uses, so classes stand out from apartments. */
export function buildClassMarker(spot: ClassSpot): HTMLElement {
  const marker = document.createElement("div");
  marker.className = "class-marker";
  const names = spot.classes.map((campusClass) => campusClass.name);
  marker.textContent = names.join(" · ");
  marker.title = `${names.join(", ")} · ${spot.buildingName}`;
  marker.setAttribute("aria-label", marker.title);
  return marker;
}

type Position = [number, number];
type WalkLineFeature =
  | { type: "Feature"; geometry: { type: "LineString"; coordinates: Position[] }; properties: { minutes: number } }
  | { type: "Feature"; geometry: { type: "Point"; coordinates: Position }; properties: { label: string } };

/** The point halfway along a path, by distance, where its walking time is written. */
function halfwayAlong(path: Position[]): Position {
  const lengths = path.slice(1).map((point, index) => Math.hypot(point[0] - path[index][0], point[1] - path[index][1]));
  let remaining = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (const [index, length] of lengths.entries()) {
    if (remaining <= length && length > 0) {
      const share = remaining / length;
      const [a, b] = [path[index], path[index + 1]];
      return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
    }
    remaining -= length;
  }
  return path[path.length - 1];
}

/**
 * Dotted lines from an apartment to each building the person has classes in, with the walk halfway
 * along each: along the streets ("20 min · 1.0 mi") once that building's route is in `routes`, and a
 * straight line marked "≈" while it's still loading or if the directions service is down.
 */
export function walkLines(
  from: LatLng,
  classes: CampusClass[],
  routes: Map<string, Position[]>,
): { type: "FeatureCollection"; features: WalkLineFeature[] } {
  const start: Position = [from.longitude, from.latitude];
  const features = classSpots(classes).flatMap((spot): WalkLineFeature[] => {
    const walk = walkInfo(from, spot);
    const path = routes.get(spot.buildingName) ?? [start, [spot.longitude, spot.latitude]];
    const label = walk.meters === null || walk.estimate ? `≈ ${walk.minutes} min` : `${walk.minutes} min · ${metersToMiles(walk.meters).toFixed(1)} mi`;
    return [
      { type: "Feature", geometry: { type: "LineString", coordinates: path }, properties: { minutes: walk.minutes } },
      { type: "Feature", geometry: { type: "Point", coordinates: halfwayAlong(path) }, properties: { label } },
    ];
  });
  return { type: "FeatureCollection", features };
}
