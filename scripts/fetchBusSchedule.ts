/**
 * Replaces the bus schedule that comes with the app, public/data/bus-schedule.json, with MTD's current
 * one. Run with: npm run fetch-bus-schedule. The live app normally reads the copy that
 * updateBusSchedule.ts keeps up to date, and uses this one when it can't.
 */
import { downloadBusSchedule, saveBusSchedule } from "./mtdFeed.ts";

await saveBusSchedule("public/data/bus-schedule.json", await downloadBusSchedule());
