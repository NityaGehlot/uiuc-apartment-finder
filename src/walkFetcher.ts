import type { LatLng } from "./distance.ts";
import { fetchRoute } from "./walkingRoutes.ts";
import { rememberWalks, walkInfo } from "./walkTimes.ts";

/**
 * Asks the walking directions service for the route of an apartment someone opens, one request at a
 * time and a second apart (the service's rule).
 */
const PAUSE_MS = 1000;
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, PAUSE_MS));
let queue: Promise<unknown> = Promise.resolve();

function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.then(pause, pause);
  return result;
}

const savedSettings = (): Storage | undefined => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
};

/**
 * The route along streets between two places, to draw on the map. Its length is remembered only when the
 * app didn't already have that walk (e.g. an apartment the person added), so times don't jump after a click.
 */
export function routeBetween(from: LatLng, to: LatLng): Promise<[number, number][] | null> {
  return inTurn(async () => {
    const route = await fetchRoute(from, to);
    if (!route) {
      return null;
    }
    if (walkInfo(from, to).estimate) {
      rememberWalks([{ from, to, meters: route.meters }], savedSettings());
    }
    return route.path;
  });
}
