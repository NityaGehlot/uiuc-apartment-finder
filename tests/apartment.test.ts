import { describe, expect, it } from "vitest";
import { type Apartment, rentPerPerson } from "../src/apartment.ts";

function apartmentWith(overrides: Partial<Apartment>): Apartment {
  return {
    id: "test",
    source: "Test",
    title: "Test apartment",
    address: "1 Test St",
    latitude: 40.11,
    longitude: -88.23,
    monthlyRent: 1200,
    rentIsPerPerson: false,
    bedrooms: 2,
    bathrooms: 1,
    squareFeet: null,
    available: "",
    petPolicy: "",
    listingUrl: null,
    photoUrl: null,
    ...overrides,
  };
}

describe("rentPerPerson", () => {
  it("splits whole-unit rent across bedrooms", () => {
    expect(rentPerPerson(apartmentWith({ monthlyRent: 1200, bedrooms: 3 }))).toBe(400);
  });

  it("keeps per-person and studio rent as listed", () => {
    expect(rentPerPerson(apartmentWith({ monthlyRent: 450, bedrooms: 4, rentIsPerPerson: true }))).toBe(450);
    expect(rentPerPerson(apartmentWith({ monthlyRent: 845, bedrooms: 0 }))).toBe(845);
  });

  it("returns null when no rent is listed", () => {
    expect(rentPerPerson(apartmentWith({ monthlyRent: null }))).toBeNull();
  });
});
