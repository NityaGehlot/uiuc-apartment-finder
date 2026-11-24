// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createTravelPlanner, type TravelMode, type Trip } from "../src/classTravel.ts";
import { buildClassTravel } from "../src/classTravelSection.ts";
import type { CampusClass } from "../src/myClasses.ts";

const apartment = { latitude: 40.1045, longitude: -88.2205 };
const siebel = { latitude: 40.1138, longitude: -88.2249 };
const cs124: CampusClass = { id: "a", name: "CS 124", buildingName: "Siebel Center for Computer Science", ...siebel, addedAt: 1 };
const path: [number, number][] = [
  [-88.2205, 40.1045],
  [-88.2249, 40.1138],
];

function planner(trips: Partial<Record<TravelMode, Trip | null>>, busAvailable = false) {
  const listeners = new Set<() => void>();
  let mode: TravelMode = "walk";
  return {
    plan: vi.fn(async () => {}),
    planPlace: vi.fn(async () => {}),
    trip: (travelMode: TravelMode) => trips[travelMode],
    busAvailable,
    mode: () => mode,
    setMode: vi.fn((next: TravelMode) => {
      mode = next;
      listeners.forEach((listener) => listener());
    }),
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    listeners,
  };
}

const chips = (section: HTMLElement) => [...section.querySelectorAll(".class-travel__time")].map((chip) => chip.textContent);

describe("Getting to your classes, in the side panel", () => {
  it("shows every class with its walking, biking, and driving times at once", () => {
    const section = buildClassTravel(apartment, [cs124], planner({
      walk: { minutes: 16, meters: 1296, path },
      bike: { minutes: 6, meters: 1400, path },
      drive: { minutes: 4, meters: 1600, path, note: "Not counting parking" },
    }));
    expect(section.querySelector("h4")!.textContent).toBe("Getting to your classes");
    expect(section.querySelector(".class-travel__class")!.textContent).toContain("CS 124 · Siebel Center for Computer Science");
    expect(chips(section)).toEqual(["16 min", "6 min", "4 min", "—"]);
    expect(section.querySelector('.class-travel__time[data-mode="drive"]')!.getAttribute("title")).toBe("Not counting parking");
  });

  it("marks the fastest way that doesn't need parking: walking, biking, or the bus", () => {
    const section = buildClassTravel(apartment, [cs124], planner({
      walk: { minutes: 16, meters: 1296, path },
      bike: { minutes: 6, meters: 1400, path },
      // Driving is faster, but it doesn't count parking, so it isn't marked.
      drive: { minutes: 4, meters: 1600, path, note: "Not counting parking" },
    }));
    const fastest = [...section.querySelectorAll<HTMLElement>('.class-travel__time[data-fastest="true"]')].map((chip) => chip.dataset.mode);
    expect(fastest).toEqual(["bike"]);
  });

  it("shows … while a time is on its way, and — when there's no route", () => {
    const section = buildClassTravel(apartment, [cs124], planner({ walk: { minutes: 16, meters: 1296, path }, bike: null }));
    expect(chips(section)).toEqual(["16 min", "—", "…", "—"]);
  });

  it("explains that bus trips aren't available yet", () => {
    const section = buildClassTravel(apartment, [cs124], planner({}));
    expect(section.querySelector('.class-travel__time[data-mode="bus"]')!.getAttribute("title")).toMatch(/bus/i);
    expect(section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.disabled).toBe(true);
  });

  it("chooses which mode's route the map draws, walking first", () => {
    const fake = planner({ walk: { minutes: 16, meters: 1296, path } });
    const section = buildClassTravel(apartment, [cs124], fake);
    const button = (mode: string) => section.querySelector<HTMLButtonElement>(`.class-travel__mode[data-mode="${mode}"]`)!;
    expect(button("walk").getAttribute("aria-pressed")).toBe("true");
    button("bike").click();
    expect(fake.setMode).toHaveBeenCalledWith("bike");
    expect(section.querySelector('.class-travel__mode[data-mode="bike"]')!.getAttribute("aria-pressed")).toBe("true");
  });

  it("asks for the trips when it's shown, and updates itself as they arrive", async () => {
    const real = createTravelPlanner({
      route: async (profile) => ({ meters: 1600, seconds: profile === "bike" ? 330 : 250, path }),
      busTrip: null,
      walkMinutes: () => 16,
      pause: async () => {},
    });
    document.body.innerHTML = "";
    const section = buildClassTravel(apartment, [cs124], real);
    document.body.append(section);
    expect(chips(section)[1]).toBe("…");
    await real.plan(apartment, [cs124]);
    expect(chips(section)).toEqual(["16 min", "6 min", "4 min", "—"]);
  });

  it("stops updating once the panel shows something else", () => {
    const fake = planner({});
    const section = buildClassTravel(apartment, [cs124], fake);
    document.body.append(section);
    section.remove();
    fake.setMode("bike");
    expect(fake.listeners.size).toBe(0);
  });
});
