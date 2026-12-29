/**
 * The daily check for new bus times, run by .github/workflows/update-bus-schedule.yml: downloads MTD's
 * schedule and, when it's a new semester's or a correction, saves it over the file given.
 * Run with: npm run update-bus-schedule -- path/to/bus-schedule.json
 */
import { readFile } from "node:fs/promises";
import type { BusSchedule } from "../src/busPlanner.ts";
import { decideBusUpdate } from "./busScheduleUpdate.ts";
import { downloadBusSchedule, saveBusSchedule } from "./mtdFeed.ts";

const path = process.argv[2];
if (!path) {
  throw new Error("Say which file to update: npm run update-bus-schedule -- path/to/bus-schedule.json");
}
const current = JSON.parse(await readFile(path, "utf8")) as BusSchedule;
const next = await downloadBusSchedule();
// "en-CA" writes dates as 2026-12-29.
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const { action, reason } = decideBusUpdate(current, next, today);
console.log(reason);
if (action === "publish") {
  await saveBusSchedule(path, next);
} else if (action === "reject") {
  // Failing here makes GitHub email Nitya, and the app keeps the times it has.
  process.exitCode = 1;
}
