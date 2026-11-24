import type { BusOption, BusSchedule } from "./busPlanner.ts";
import type { LatLng } from "./distance.ts";
import type { IconName } from "./icons.ts";

/**
 * Getting from an apartment to each class building by every way Google Maps offers: walking, biking,
 * driving, and the bus. Only for the apartment someone opens, one request at a time and a second apart
 * (the free directions service's rule), and kept so reopening it is instant. Times come first, every
 * class's at once for each way of getting there; then the routes the map is showing, one by one.
 */
export type TravelMode = "walk" | "bike" | "drive" | "bus";
/** The free directions service's names for walking, biking, and driving. */
export type RouteProfile = "foot" | "bike" | "car";

export const TRAVEL_MODES: { mode: TravelMode; label: string; icon: IconName }[] = [
  { mode: "walk", label: "Walk", icon: "walk" },
  { mode: "bike", label: "Bike", icon: "bike" },
  { mode: "drive", label: "Drive", icon: "car" },
  { mode: "bus", label: "Bus", icon: "bus" },
];

type Position = [number, number];

/** One way of getting to a class: how long, how far (when known), the route to draw, and a short note. */
export interface Trip {
  minutes: number;
  meters: number | null;
  path: Position[];
  note?: string;
  /**
   * A bus trip's walk to the stop, ride, and walk to class, each drawn in its own style. A walk with
   * `from` and `to` is a straight line until it's drawn along streets.
   */
  legs?: { mode: "walk" | "bus"; path: Position[]; from?: LatLng; to?: LatLng }[];
  /** True when walking all the way is at least as quick as the bus. */
  walkIsFaster?: boolean;
  /** The bus options behind a bus trip, for working out when to leave for each class. */
  bus?: { schedule: BusSchedule; options: BusOption[] };
}

export interface TravelServices {
  route: (profile: RouteProfile, from: LatLng, to: LatLng) => Promise<{ meters: number; seconds: number; path: Position[] } | null>;
  /**
   * The time and length to many places in one request; null for all when that fails, and then each
   * class's route is asked for one at a time instead.
   */
  table?: (profile: RouteProfile, from: LatLng, destinations: LatLng[]) => Promise<({ meters: number | null; seconds: number } | null)[] | null>;
  /** Plans a bus trip, given the walk there (to tell when walking is faster); null when buses aren't available. */
  busTrip: ((from: LatLng, to: LatLng, walkMinutes: number | null) => Promise<Trip | null>) | null;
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
/**
 * Modes whose times are asked for all at once. The driving server takes about 9 seconds to answer for
 * many places together, but a fraction of a second for one route, so driving goes class by class.
 */
const TIMES_AT_ONCE: TravelMode[] = ["walk", "bike"];

const placeKey = (place: LatLng) => `${place.latitude.toFixed(5)},${place.longitude.toFixed(5)}`;
const tripKey = (mode: TravelMode, from: LatLng, to: LatLng) => `${mode}|${placeKey(from)}|${placeKey(to)}`;

/** One request (or, for buses, one look at the schedule) for the planner to make next. */
type Task =
  | { kind: "times"; mode: Exclude<TravelMode, "bus">; from: LatLng; destinations: LatLng[] }
  | { kind: "route"; mode: Exclude<TravelMode, "bus">; from: LatLng; to: LatLng }
  | { kind: "bus"; from: LatLng; to: LatLng }
  | { kind: "draw"; mode: TravelMode; from: LatLng; to: LatLng };

export function createTravelPlanner(services: TravelServices): TravelPlanner {
  /** Known trips; null means the service had no route. Keys that are asked for but not back yet are "pending". */
  const trips = new Map<string, Trip | null | "pending">();
  /** Trips whose route on the map is along streets (or as good as it will get). */
  const drawn = new Set<string>();
  /** Modes whose all-at-once times failed for an apartment, so its classes are asked for one by one. */
  const timesFailed = new Set<string>();
  const listeners = new Set<() => void>();
  let mode: TravelMode = "walk";
  let current: { from: LatLng; destinations: LatLng[] } | null = null;
  /** A nearby place someone clicked; only its walk is asked for. */
  let place: { from: LatLng; to: LatLng } | null = null;
  let running: Promise<void> = Promise.resolve();
  /** True while run() is working through the list; a new plan joins it instead of starting another. */
  let active = false;

  const changed = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };

  // Buses right after walking: they're worked out from MTD's schedule here and only need the walk.
  const modesToAsk: TravelMode[] = services.busTrip ? ["walk", "bus", "bike", "drive"] : ["walk", "bike", "drive"];
  /** Route to the door the walking time was measured to; the trip is still filed under the building. */
  const door = (from: LatLng, to: LatLng) => services.entrance?.(from, to) ?? to;

  /**
   * The next thing to ask for: a clicked place's walk, then every class's walking time, bus, biking and
   * driving time, then the routes of the mode the map shows.
   */
  function nextTask(): Task | null {
    if (place && !trips.has(tripKey("walk", place.from, place.to))) {
      return { kind: "route", mode: "walk", ...place };
    }
    if (!current) {
      return null;
    }
    const { from, destinations } = current;
    const settled = (key: string) => trips.has(key) && trips.get(key) !== "pending";
    for (const travelMode of modesToAsk) {
      const missing = destinations.filter((to) => !trips.has(tripKey(travelMode, from, to)));
      if (travelMode === "bus") {
        // A bus waits for the walk there, to tell whether walking is faster.
        const ready = missing.find((to) => settled(tripKey("walk", from, to)));
        if (ready) {
          return { kind: "bus", from, to: ready };
        }
        continue;
      }
      if (missing.length === 0) {
        continue;
      }
      return services.table && TIMES_AT_ONCE.includes(travelMode) && !timesFailed.has(tripKey(travelMode, from, from))
        ? { kind: "times", mode: travelMode, from, destinations: missing }
        : { kind: "route", mode: travelMode, from, to: missing[0] };
    }
    const undrawn = destinations.find((to) => {
      const trip = trips.get(tripKey(mode, from, to));
      return trip && trip !== "pending" && !drawn.has(tripKey(mode, from, to));
    });
    return undrawn ? { kind: "draw", mode, from, to: undrawn } : null;
  }

  const minutesFor = (travelMode: Exclude<TravelMode, "bus">, from: LatLng, to: LatLng, meters: number | null, seconds: number) =>
    travelMode === "walk" && meters !== null ? services.walkMinutes(from, to, meters) : Math.max(1, Math.round(seconds / 60));

  const tripFor = (travelMode: Exclude<TravelMode, "bus">, minutes: number, meters: number | null, path: Position[]): Trip =>
    travelMode === "drive" ? { minutes, meters, path, note: "Not counting parking" } : { minutes, meters, path };

  const routeAlong = (profile: RouteProfile, from: LatLng, to: LatLng) => services.route(profile, from, to).catch(() => null);

  async function perform(task: Task): Promise<void> {
    switch (task.kind) {
      case "times": {
        const keys = task.destinations.map((to) => tripKey(task.mode, task.from, to));
        keys.forEach((key) => trips.set(key, "pending"));
        const times = await services.table!(PROFILES[task.mode], task.from, task.destinations.map((to) => door(task.from, to))).catch(() => null);
        if (!times) {
          // Ask for each class on its own instead.
          keys.forEach((key) => trips.delete(key));
          timesFailed.add(tripKey(task.mode, task.from, task.from));
          return;
        }
        task.destinations.forEach((to, index) => {
          const time = times[index];
          trips.set(keys[index], time ? tripFor(task.mode, minutesFor(task.mode, task.from, to, time.meters, time.seconds), time.meters, []) : null);
        });
        return;
      }
      case "route": {
        const key = tripKey(task.mode, task.from, task.to);
        trips.set(key, "pending");
        const route = await routeAlong(PROFILES[task.mode], task.from, door(task.from, task.to));
        trips.set(key, route && tripFor(task.mode, minutesFor(task.mode, task.from, task.to, route.meters, route.seconds), route.meters, route.path));
        drawn.add(key);
        return;
      }
      case "bus": {
        const key = tripKey("bus", task.from, task.to);
        trips.set(key, "pending");
        const walk = trips.get(tripKey("walk", task.from, task.to));
        trips.set(key, await services.busTrip!(task.from, task.to, walk && walk !== "pending" ? walk.minutes : null).catch(() => null));
        return;
      }
      case "draw": {
        // Only the line changes; the time shown stays the same.
        const key = tripKey(task.mode, task.from, task.to);
        drawn.add(key);
        const trip = trips.get(key) as Trip;
        if (task.mode !== "bus") {
          const route = await routeAlong(PROFILES[task.mode], task.from, door(task.from, task.to));
          // A biking time comes without its length; the route has it.
          trips.set(key, route ? { ...trip, path: route.path, meters: trip.meters ?? route.meters } : trip);
          return;
        }
        // Two walks, so two requests a second apart; run() waits for this one to finish.
        const legs = [];
        for (const leg of trip.legs ?? []) {
          const route = leg.from && leg.to ? await routeAlong("foot", leg.from, leg.to) : null;
          if (leg.from && leg.to) {
            await services.pause(PAUSE_MS);
          }
          legs.push(route ? { ...leg, path: route.path } : leg);
        }
        trips.set(key, legs.length > 0 ? { ...trip, legs, path: legs.flatMap((leg) => leg.path) } : trip);
        return;
      }
    }
  }

  /**
   * Starts a request a second, without waiting for a slow answer before starting the next (the
   * service's rule is about how often, not how many at once). When there's nothing to start, it waits
   * for an answer, which may make more to do (a bus needs its walk; a route needs its time).
   */
  async function run(): Promise<void> {
    active = true;
    const answering = new Set<Promise<void>>();
    try {
      for (;;) {
        const task = nextTask();
        if (!task) {
          if (answering.size === 0) {
            break;
          }
          await Promise.race(answering);
          continue;
        }
        const work = perform(task).then(changed, changed);
        if (task.kind === "bus" || (task.kind === "draw" && task.mode === "bus")) {
          // A bus is worked out here, and a bus route paces its own two requests.
          await work;
          continue;
        }
        answering.add(work);
        void work.then(() => answering.delete(work));
        await services.pause(PAUSE_MS);
      }
    } finally {
      // Cleared in the same step as finding no more work, so a plan asked for just after starts a new run.
      active = false;
    }
  }

  function keepRunning(): Promise<void> {
    if (!active) {
      running = run();
    }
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
      // Draw this mode's routes, if they aren't yet.
      void keepRunning();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
