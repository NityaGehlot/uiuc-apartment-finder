import { type LatLng, metersToMiles } from "./distance.ts";
import type { CampusClass } from "./myClasses.ts";
import type { TravelMode, TravelPlanner } from "./classTravel.ts";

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
type TravelLineFeature =
  | { type: "Feature"; geometry: { type: "LineString"; coordinates: Position[] }; properties: { mode: TravelMode } }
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
 * The routes for one way of travel (walking, biking, driving) from an apartment to each building the
 * person has classes in, with the time and distance halfway along each ("6 min · 1.0 mi"). A building only
 * gets a line once that mode's route has arrived; there's never a straight-line stand-in (Nitya's choice).
 */
export function travelLines(
  from: LatLng,
  classes: CampusClass[],
  planner: Pick<TravelPlanner, "trip">,
  mode: TravelMode,
): { type: "FeatureCollection"; features: TravelLineFeature[] } {
  const features = classSpots(classes).flatMap((spot): TravelLineFeature[] => {
    const trip = planner.trip(mode, from, spot);
    if (!trip) {
      return [];
    }
    const label = trip.meters === null ? `${trip.minutes} min` : `${trip.minutes} min · ${metersToMiles(trip.meters).toFixed(1)} mi`;
    return [
      { type: "Feature", geometry: { type: "LineString", coordinates: trip.path }, properties: { mode } },
      { type: "Feature", geometry: { type: "Point", coordinates: halfwayAlong(trip.path) }, properties: { label } },
    ];
  });
  return { type: "FeatureCollection", features };
}

/** The walking route from an apartment to a nearby place someone clicked, its "5 min · 0.2 mi", and where that goes; null until it arrives. */
export function placeRoute(from: LatLng, place: LatLng, planner: Pick<TravelPlanner, "trip">): { path: Position[]; label: string; at: Position } | null {
  const trip = planner.trip("walk", from, place);
  if (!trip) {
    return null;
  }
  const label = trip.meters === null ? `${trip.minutes} min` : `${trip.minutes} min · ${metersToMiles(trip.meters).toFixed(1)} mi`;
  return { path: trip.path, label, at: halfwayAlong(trip.path) };
}

/**
 * A route's time and distance as a small tag. It's a page element (like the pins) rather than map text,
 * so it can sit above every pin and never be hidden: pink for classes, orange for nearby places.
 */
export function buildRouteLabel(text: string, kind: "class" | "place"): HTMLElement {
  const label = document.createElement("div");
  label.className = `route-label route-label--${kind}`;
  label.textContent = text;
  return label;
}

