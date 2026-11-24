import { type BusSchedule, busOptions } from "./busPlanner.ts";
import type { Trip } from "./classTravel.ts";
import type { LatLng } from "./distance.ts";

type Position = [number, number];

interface BusTripServices {
  /** MTD's schedule, or null when it can't be loaded. */
  loadSchedule: () => Promise<BusSchedule | null>;
}

const straight = (from: LatLng, to: LatLng): Position[] => [
  [from.longitude, from.latitude],
  [to.longitude, to.latitude],
];

/**
 * The fastest direct bus from an apartment to a class building as a trip for "Getting to your classes"
 * and the map: the walk to the stop, the ride along the bus's own path, and the walk to class. It's
 * worked out from MTD's schedule alone, with the walks estimated, so every class's bus shows at once;
 * the planner draws the walks along streets only when the map shows the bus. Every class gets a bus:
 * when no stop is within a 10-minute walk, the walks can be longer (so you get off at the stop that gets
 * you there soonest), and when walking all the way is quicker, it's marked.
 */
export function createBusTrips(services: BusTripServices): (from: LatLng, to: LatLng, walkMinutes: number | null) => Promise<Trip | null> {
  let schedule: Promise<BusSchedule | null> | null = null;

  return async (from, to, walkMinutes) => {
    schedule ??= services.loadSchedule().catch(() => null);
    const loaded = await schedule;
    if (!loaded) {
      return null;
    }
    const nearby = busOptions(loaded, from, to);
    const options = nearby.length > 0 ? nearby : busOptions(loaded, from, to, Infinity);
    if (options.length === 0) {
      return null;
    }
    const [best] = options;
    const { pattern, board, alight } = best;
    const stopAt = (index: number): LatLng => ({ latitude: loaded.stops[pattern.stops[index]][1], longitude: loaded.stops[pattern.stops[index]][2] });
    const boardAt = stopAt(board);
    const alightAt = stopAt(alight);
    const ridePath = loaded.shapes[pattern.shape].slice(pattern.shapeAt[board], pattern.shapeAt[alight] + 1);
    const legs: NonNullable<Trip["legs"]> = [
      { mode: "walk", path: straight(from, boardAt), from, to: boardAt },
      { mode: "bus", path: ridePath },
      { mode: "walk", path: straight(alightAt, to), from: alightAt, to },
    ];
    return {
      minutes: best.minutes,
      meters: null,
      path: legs.flatMap((leg) => leg.path),
      note: `${best.routeName} from ${best.boardStop}`,
      // Only when walking is actually quicker; the same time isn't faster.
      walkIsFaster: walkMinutes !== null && walkMinutes < best.minutes,
      legs,
      bus: { schedule: loaded, options },
    };
  };
}
