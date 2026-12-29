import type { BusSchedule } from "./busPlanner.ts";

/**
 * The bus schedule that GitHub checks against MTD's every day (.github/workflows/update-bus-schedule.yml),
 * kept on its own branch so new bus times reach the app without publishing it again.
 */
export const UPDATED_SCHEDULE_URL = "https://raw.githubusercontent.com/NityaGehlot/uiuc-apartment-finder/bus-data/bus-schedule.json";
/** Long enough for a slow phone connection; after that, the schedule that came with the app will do. */
const TIMEOUT_MS = 10_000;

function isBusSchedule(data: unknown): data is BusSchedule {
  const schedule = data as Partial<BusSchedule> | null;
  return (
    typeof schedule?.feedStart === "string" &&
    typeof schedule.feedEnd === "string" &&
    [schedule.stops, schedule.routes, schedule.services, schedule.shapes, schedule.patterns].every(Array.isArray)
  );
}

/** The up-to-date schedule, or the one that came with the app when that can't be loaded. */
export async function loadBusSchedule(loadSaved: () => Promise<BusSchedule>, fetcher: typeof fetch = fetch): Promise<BusSchedule> {
  try {
    const response = await fetcher(UPDATED_SCHEDULE_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const data: unknown = response.ok ? await response.json() : null;
    if (isBusSchedule(data)) {
      return data;
    }
  } catch {
    // Offline, too slow, or unreadable: the saved schedule below still works.
  }
  return loadSaved();
}
