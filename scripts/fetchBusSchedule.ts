/**
 * Downloads MTD's published bus schedule (GTFS, free, no key; MTD's site says to use it for large
 * amounts of data) and saves the part the app needs to public/data/bus-schedule.json.
 * Run with: npm run fetch-bus-schedule (once a semester, when MTD posts the new schedule).
 * Needs the `unzip` command, which macOS and Linux have.
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildBusSchedule } from "./gtfs.ts";

const FEED_URL = "https://developer.mtd.org/gtfs/google_transit.zip";
const NEEDED = ["routes.txt", "stops.txt", "trips.txt", "stop_times.txt", "calendar.txt", "calendar_dates.txt", "shapes.txt"];

const folder = await mkdtemp(join(tmpdir(), "mtd-gtfs-"));
try {
  const response = await fetch(FEED_URL);
  if (!response.ok) {
    throw new Error(`MTD's schedule download failed: ${response.status} ${response.statusText}`);
  }
  const zipPath = join(folder, "feed.zip");
  await writeFile(zipPath, Buffer.from(await response.arrayBuffer()));
  execFileSync("unzip", ["-oq", zipPath, ...NEEDED, "-d", folder]);
  const present = new Set(await readdir(folder));
  const files = Object.fromEntries(
    await Promise.all(NEEDED.filter((name) => present.has(name)).map(async (name) => [name, await readFile(join(folder, name), "utf8")] as const)),
  );
  const schedule = buildBusSchedule(files);
  // On one line: the app downloads this file, and indenting thousands of short lists would make it several times bigger.
  const data = { fetchedAt: new Date().toISOString(), source: "Champaign-Urbana Mass Transit District (developer.mtd.org)", ...schedule };
  await writeFile("public/data/bus-schedule.json", JSON.stringify(data) + "\n");
  const trips = schedule.patterns.reduce((sum, pattern) => sum + pattern.trips.length, 0);
  console.log(`${schedule.routes.length} routes, ${schedule.stops.length} stops, ${trips} trips, ${schedule.feedStart} to ${schedule.feedEnd}`);
} finally {
  await rm(folder, { recursive: true, force: true });
}
