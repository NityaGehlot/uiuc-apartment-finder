import { describe, expect, it } from "vitest";
import { type Apartment, MANUAL_SOURCE } from "../src/apartment.ts";
import { type ApartmentNeeds, NO_NEEDS } from "../src/apartmentNeeds.ts";
import { ratingFacts, ratingForYou } from "../src/apartmentRating.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import type { ComparedPlace } from "../src/needsFit.ts";

const needs = (changes: Partial<ApartmentNeeds>): ApartmentNeeds => ({ ...NO_NEEDS, ...changes });

/** An apartment `blocksNorth` × 0.001° north of the Main Quad (about 2 minutes' walk per step). */
function place(title: string, monthlyRent: number | null, bedrooms: number | null, blocksNorth = 2): ComparedPlace {
  const apartment: Apartment = {
    id: title.toLowerCase(),
    source: MANUAL_SOURCE,
    title,
    address: "",
    latitude: MAIN_QUAD.latitude + blocksNorth * 0.001,
    longitude: MAIN_QUAD.longitude,
    monthlyRent,
    rentIsPerPerson: true,
    bedrooms,
    bathrooms: null,
    squareFeet: null,
    available: "",
    petPolicy: "",
    listingUrl: null,
    photoUrl: null,
  };
  return { apartment };
}

describe("ratingForYou", () => {
  it("has nothing to rate until you fill in what you're looking for", () => {
    expect(ratingForYou(place("A", 900, 2), NO_NEEDS, [])).toBeNull();
  });

  it("is 10/10 when everything you asked for is met, using the same checks as Compare", () => {
    const rating = ratingForYou(place("A", 900, 2), needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2, maxWalkMinutes: 15 }), []);
    expect(rating).toEqual({ score: 10, met: ["$900/bed", "2 bed", expect.stringMatching(/min walk$/)], missed: [], unknown: [] });
  });

  it("scores only what we know, and lists what we don't instead of guessing", () => {
    const rating = ratingForYou(place("A", null, 3), needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2, maxWalkMinutes: 15 }), []);
    expect(rating?.score).toBe(5);
    expect(rating?.missed).toEqual(["No 2 bed"]);
    expect(rating?.unknown).toEqual(["Price not listed"]);
  });

  it("gives no score when nothing you asked about is known", () => {
    expect(ratingForYou(place("A", null, null), needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 }), [])).toEqual({
      score: null,
      met: [],
      missed: [],
      unknown: ["Price not listed", "Bedrooms not listed"],
    });
  });
});

describe("ratingFacts", () => {
  it("is the only information the AI gets for its message, with unknowns marked as not to be guessed", () => {
    const rating = ratingForYou(place("Seven07", null, 3), needs({ minRentPerBed: 800, maxRentPerBed: 1000, bedrooms: 2 }), [])!;
    expect(ratingFacts("Seven07", rating)).toBe(
      ["Apartment: Seven07", "Rating for you: 0/10", "Doesn't match: No 2 bed", "Not in our data (don't guess): Price not listed"].join("\n"),
    );
  });

  it("says when there's not enough information to rate", () => {
    const rating = ratingForYou(place("A", null, null), needs({ bedrooms: 2 }), [])!;
    expect(ratingFacts("A", rating)).toBe(["Apartment: A", "Rating for you: not enough information", "Not in our data (don't guess): Bedrooms not listed"].join("\n"));
  });
});
