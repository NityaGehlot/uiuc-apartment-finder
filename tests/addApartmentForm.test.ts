import { describe, expect, it } from "vitest";
import { type ApartmentFormInput, validateApartmentForm } from "../src/addApartmentForm.ts";

const validInput: ApartmentFormInput = {
  name: "2BR on Green",
  address: "309 E Green St, Champaign",
  monthlyRent: "$1,200",
  rentIsPerPerson: false,
  bedrooms: "2",
  bathrooms: "1",
  squareFeet: "",
  listingUrl: "",
};

describe("validateApartmentForm", () => {
  it("accepts a filled-in form and converts the numbers", () => {
    const result = validateApartmentForm(validInput);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.details).toMatchObject({ title: "2BR on Green", monthlyRent: 1200, bedrooms: 2, squareFeet: null });
    }
  });

  it("rejects a missing name or address", () => {
    expect(validateApartmentForm({ ...validInput, name: "  " }).ok).toBe(false);
    expect(validateApartmentForm({ ...validInput, address: "" }).ok).toBe(false);
  });

  it("rejects numbers that are not numbers or are out of range", () => {
    expect(validateApartmentForm({ ...validInput, monthlyRent: "cheap" }).ok).toBe(false);
    expect(validateApartmentForm({ ...validInput, bedrooms: "-1" }).ok).toBe(false);
  });

  it("only accepts https listing links", () => {
    expect(validateApartmentForm({ ...validInput, listingUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(validateApartmentForm({ ...validInput, listingUrl: "https://ram.appfolio.com/listings" }).ok).toBe(true);
  });
});
