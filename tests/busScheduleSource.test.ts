import { describe, expect, it, vi } from "vitest";
import { loadBusSchedule, UPDATED_SCHEDULE_URL } from "../src/busScheduleSource.ts";

const saved = { feedStart: "2026-08-09", feedEnd: "2026-12-19", stops: [], routes: [], services: [], shapes: [], patterns: [] };
const updated = { ...saved, feedStart: "2027-01-17", feedEnd: "2027-05-15" };
const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe("where the app gets its bus schedule", () => {
  it("uses the one the daily check keeps up to date", async () => {
    const fetcher = answer(updated);
    const loadSaved = vi.fn(async () => saved);
    expect(await loadBusSchedule(loadSaved, fetcher)).toEqual(updated);
    expect(fetcher).toHaveBeenCalledWith(UPDATED_SCHEDULE_URL, expect.anything());
    expect(loadSaved).not.toHaveBeenCalled();
  });

  it("falls back to the one that came with the app when that can't be reached, is missing, or is broken", async () => {
    const offline = vi.fn(async () => Promise.reject(new TypeError("offline")));
    for (const fetcher of [offline, answer(updated, false), answer({ message: "oops" }), answer(null)]) {
      expect(await loadBusSchedule(async () => saved, fetcher)).toEqual(saved);
    }
  });
});
