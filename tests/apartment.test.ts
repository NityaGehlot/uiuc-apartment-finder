import { describe, expect, it } from "vitest";
import { type Apartment, guessRentIsPerPerson, rentPerPerson } from "../src/apartment.ts";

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

describe("guessRentIsPerPerson", () => {
  it("recognizes individual leases from the title", () => {
    expect(guessRentIsPerPerson("2-Bed Apartment – Individual Bedroom Leases", 545, 2)).toBe(true);
    expect(guessRentIsPerPerson("Furnished Bedrooms Near Downtown Urbana", 450, 3)).toBe(true);
  });

  it("treats rent too low for a whole unit as per person", () => {
    expect(guessRentIsPerPerson("Fall 2026 Leasing – 4-Bedroom, 2-Bath", 590, 4)).toBe(true);
  });

  it("treats ordinary listings as whole-unit rent", () => {
    expect(guessRentIsPerPerson("3 Bedroom Duplex in West Champaign", 1300, 3)).toBe(false);
  });
});
