// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createTravelPlanner } from "../src/classTravel.ts";
import type { NearbyPlace } from "../src/nearbyPlaces.ts";
import { buildPlaceDetails } from "../src/placeDetails.ts";

const origin = { name: "Gregory Place West", latitude: 40.1045, longitude: -88.2205 };
const coffee = { name: "Kung Fu Tea", category: "coffee", latitude: 40.1052, longitude: -88.2214 } as NearbyPlace;
const walkLine = (details: HTMLElement) => [...details.querySelectorAll(".building-details__facts li")].map((item) => item.textContent).find((text) => text?.includes("walk"));

describe("a nearby place's walk in the side panel", () => {
  it("is an estimate until the route arrives, then matches the route on the map", async () => {
    const travel = createTravelPlanner({
      route: async () => ({ meters: 402, seconds: 300, path: [[-88.2205, 40.1045], [-88.2214, 40.1052]] }),
      busTrip: null,
      walkMinutes: () => 5,
      pause: async () => {},
    });
    const details = buildPlaceDetails(coffee, origin, () => {}, travel);
    document.body.replaceChildren(details);
    expect(walkLine(details)).toMatch(/^About \d+ min walk from Gregory Place West$/);
    await travel.planPlace(origin, coffee);
    expect(walkLine(details)).toBe("5 min walk from Gregory Place West · 0.2 mi");
  });
});
