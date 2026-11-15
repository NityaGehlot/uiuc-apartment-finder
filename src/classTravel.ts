import type { LatLng } from "./distance.ts";

/**
 * Getting from an apartment to each class building by every way Google Maps offers: walking, biking,
 * driving, and the bus. Routes are asked for only for the apartment someone opens, one request at a
 * time and a second apart (the free directions service's rule), and kept so reopening it is instant.
 */
export type TravelMode = "walk" | "bike" | "drive" | "bus";
/** The free directions service's names for walking, biking, and driving. */
export type RouteProfile = "foot" | "bike" | "car";

export const TRAVEL_MODES: { mode: TravelMode; label: string; icon: string }[] = [
  { mode: "walk", label: "Walk", icon: "🚶" },
  { mode: "bike", label: "Bike", icon: "🚲" },
  { mode: "drive", label: "Drive", icon: "🚗" },
  { mode: "bus", label: "Bus", icon: "🚌" },
];

type Position = [number, number];

/** One way of getting to a class: how long, how far (when known), the route to draw, and a short note. */
export interface Trip {
  minutes: number;
  meters: number | null;
  path: Position[];
  note?: string;
}

export interface TravelServices {
  route: (profile: RouteProfile, from: LatLng, to: LatLng) => Promise<{ meters: number; seconds: number; path: Position[] } | null>;
  /** Plans a bus trip, or null when there's no MTD key to ask with. */
  busTrip: ((from: LatLng, to: LatLng) => Promise<Trip | null>) | null;
  /** Walking minutes along streets from the rest of the app, so every screen shows the same walk; given the route's length for places the app hasn't measured. */
  walkMinutes: (from: LatLng, to: LatLng, routeMeters: number) => number;
  pause: (ms: number) => Promise<void>;
  /** The building door a walk was measured to, so the route ends there instead of the building's middle. */
  entrance?: (from: LatLng, to: LatLng) => LatLng | null;
}

export interface TravelPlanner {
  /** Asks for every trip from this apartment to these class buildings that isn't known yet. */
  plan(from: LatLng, destinations: LatLng[]): Promise<void>;
  /** Asks for the walk from the open apartment to a nearby place someone clicked, ahead of any class trips still waiting. */
  planPlace(from: LatLng, place: LatLng): Promise<void>;
  /** The trip, null when there isn't one, or undefined while it hasn't arrived yet. */
  trip(mode: TravelMode, from: LatLng, to: LatLng): Trip | null | undefined;
  readonly busAvailable: boolean;
  /** Which mode's routes the map draws. */
  mode(): TravelMode;
  setMode(mode: TravelMode): void;
  /** Called as trips arrive and when the mode changes; returns a function that stops it. */
  onChange(listener: () => void): () => void;
}

const PAUSE_MS = 1000;
const PROFILES: Record<Exclude<TravelMode, "bus">, RouteProfile> = { walk: "foot", bike: "bike", drive: "car" };

const placeKey = (place: LatLng) => `${place.latitude.toFixed(5)},${place.longitude.toFixed(5)}`;
const tripKey = (mode: TravelMode, from: LatLng, to: LatLng) => `${mode}|${placeKey(from)}|${placeKey(to)}`;

export function createTravelPlanner(services: TravelServices): TravelPlanner {
  /** Known trips; null means the service had no route. Keys that are asked for but not back yet are "pending". */
  const trips = new Map<string, Trip | null | "pending">();
  const listeners = new Set<() => void>();
  let mode: TravelMode = "walk";
  let current: { from: LatLng; destinations: LatLng[] } | null = null;
  /** A nearby place someone clicked; only its walk is asked for. */
  let place: { from: LatLng; to: LatLng } | null = null;
  let running: Promise<void> | null = null;

  const changed = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };

  const modesToAsk: TravelMode[] = services.busTrip ? ["walk", "bike", "drive", "bus"] : ["walk", "bike", "drive"];

  /** The next trip to ask for: every class by walking first (the default view), then biking, driving, and buses. */
  function nextTrip(): { mode: TravelMode; from: LatLng; to: LatLng } | null {
    if (place && !trips.has(tripKey("walk", place.from, place.to))) {
      return { mode: "walk", ...place };
    }
    if (!current) {
      return null;
    }
    for (const travelMode of modesToAsk) {
      for (const to of current.destinations) {
        if (!trips.has(tripKey(travelMode, current.from, to))) {
          return { mode: travelMode, from: current.from, to };
        }
      }
    }
    return null;
  }

  async function ask(travelMode: TravelMode, from: LatLng, to: LatLng): Promise<Trip | null> {
    if (travelMode === "bus") {
      return services.busTrip ? services.busTrip(from, to) : null;
    }
    // Route to the door the walking time was measured to; the trip is still filed under the building.
    const route = await services.route(PROFILES[travelMode], from, services.entrance?.(from, to) ?? to);
    await services.pause(PAUSE_MS);
    if (!route) {
      return null;
    }
    const minutes = travelMode === "walk" ? services.walkMinutes(from, to, route.meters) : Math.max(1, Math.round(route.seconds / 60));
    return travelMode === "drive"
      ? { minutes, meters: route.meters, path: route.path, note: "Not counting parking" }
      : { minutes, meters: route.meters, path: route.path };
  }

  async function run(): Promise<void> {
    for (let next = nextTrip(); next; next = nextTrip()) {
      const key = tripKey(next.mode, next.from, next.to);
      trips.set(key, "pending");
      try {
        trips.set(key, await ask(next.mode, next.from, next.to));
      } catch {
        trips.set(key, null);
      }
      changed();
    }
  }

  function keepRunning(): Promise<void> {
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    plan(from, destinations) {
      // Only the apartment that's open matters; anything still waiting for an older one is dropped.
      current = { from, destinations };
      return keepRunning();
    },
    planPlace(from, to) {
      place = { from, to };
      return keepRunning();
    },
    trip(travelMode, from, to) {
      if (travelMode === "bus" && !services.busTrip) {
        return null;
      }
      const trip = trips.get(tripKey(travelMode, from, to));
      return trip === "pending" ? undefined : trip;
    },
    busAvailable: services.busTrip !== null,
    mode: () => mode,
    setMode(next) {
      mode = next;
      changed();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
