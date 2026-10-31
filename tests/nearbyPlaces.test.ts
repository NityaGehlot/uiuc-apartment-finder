import { describe, expect, it } from "vitest";
import { parseNearbyPlaces } from "../scripts/parseNearbyPlaces.ts";
import { closestPlaces, type NearbyPlace, parseChosenCategories } from "../src/nearbyPlaces.ts";
import { placeLink } from "../src/placeDetails.ts";

const apartment = { latitude: 40.11, longitude: -88.23 };
const place = (category: NearbyPlace["category"], name: string, latitude: number): NearbyPlace => ({ category, name, latitude, longitude: -88.23 });
const places = [place("grocery", "Far Market", 40.12), place("grocery", "Close Market", 40.111), place("bus", "Green & Wright", 40.1101)];

describe("closestPlaces", () => {
  it("finds the closest place of each chosen kind, in a steady order, with its walk", () => {
    const closest = closestPlaces(apartment, places, ["grocery", "bus"]);
    expect(closest.map(({ label, name }) => [label, name])).toEqual([["Bus stop", "Green & Wright"], ["Grocery", "Close Market"]]);
    expect(closest[1].minutes).toBeGreaterThan(0);
  });

  it("leaves out kinds someone didn't choose, and kinds with no places", () => {
    expect(closestPlaces(apartment, places, ["bus"]).map((entry) => entry.label)).toEqual(["Bus stop"]);
    expect(closestPlaces(apartment, places, ["gym"])).toEqual([]);
  });
});

describe("placeLink", () => {
  it("uses the place's website, or a search when it has no safe one", () => {
    expect(placeLink({ ...places[0], website: "https://market.example" })).toEqual({ url: "https://market.example", label: "Visit website ↗" });
    expect(placeLink(places[0]).url).toContain("google.com/search");
    expect(placeLink({ ...places[0], website: "javascript:alert(1)" }).label).toBe("Search for this place ↗");
  });
});

describe("parseChosenCategories", () => {
  it("starts with the essentials", () => {
    expect(parseChosenCategories(null)).toEqual(["bus", "grocery", "restaurant", "coffee"]);
  });

  it("keeps someone's choice, even choosing nothing, and ignores unknown or broken values", () => {
    expect(parseChosenCategories('["gym","bus","old-kind"]')).toEqual(["bus", "gym"]);
    expect(parseChosenCategories("[]")).toEqual([]);
    expect(parseChosenCategories("not json")).toEqual(["bus", "grocery", "restaurant", "coffee"]);
  });
});

describe("parseNearbyPlaces", () => {
  it("reads places from points and outlines, sorting them into kinds", () => {
    const parsed = parseNearbyPlaces({
      elements: [
        { lat: 40.11, lon: -88.2, tags: { amenity: "cafe", name: "Bean" } },
        { center: { lat: 40.1, lon: -88.21 }, tags: { shop: "supermarket", name: "County Market" } },
      ],
    });
    expect(parsed.map((entry) => [entry.category, entry.name, entry.latitude])).toEqual([["coffee", "Bean", 40.11], ["grocery", "County Market", 40.1]]);
  });

  it("keeps the details shown when a place is opened", () => {
    const [cafe] = parseNearbyPlaces({
      elements: [{
        lat: 40.11,
        lon: -88.2,
        tags: { amenity: "cafe", name: "Bean", "addr:housenumber": "12", "addr:street": "Green Street", "contact:website": "https://bean.example", phone: "217-555-0100", opening_hours: "Mo-Fr 07:00-20:00" },
      }],
    });
    expect(cafe).toMatchObject({ address: "12 Green Street", website: "https://bean.example", phone: "217-555-0100", hours: "Mo-Fr 07:00-20:00" });
  });

  it("skips unnamed places and repeats", () => {
    const stop = { lat: 40.11, lon: -88.2, tags: { highway: "bus_stop", name: "Green & Wright" } };
    expect(parseNearbyPlaces({ elements: [stop, stop, { lat: 40.1, lon: -88.2, tags: { highway: "bus_stop" } }] })).toHaveLength(1);
  });
});
