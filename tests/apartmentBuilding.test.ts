import { describe, expect, it } from "vitest";
import { type ApartmentBuilding, buildingLink, formatRentRange, mergeBuildingDetails } from "../src/apartmentBuilding.ts";
import { buildingFacts } from "../src/buildingPopup.ts";

const seven07: ApartmentBuilding = {
  id: "seven07|707 south fourth street",
  name: "Seven07",
  address: "707 South Fourth Street, Champaign",
  latitude: 40.1095,
  longitude: -88.2353,
  website: "https://liveseven07.com",
  landlord: null,
  floors: 13,
};

describe("mergeBuildingDetails", () => {
  it("attaches typed-in details by name, ignoring capitalization", () => {
    const [merged] = mergeBuildingDetails([seven07], { seven07: { rentPerPersonFrom: 899, bedrooms: "Studio – 4 bed" } });
    expect(merged.details).toEqual({ rentPerPersonFrom: 899, bedrooms: "Studio – 4 bed" });
  });

  it("lets a typed-in website and landlord replace OpenStreetMap's", () => {
    const [merged] = mergeBuildingDetails([seven07], { Seven07: { website: "https://example.com/seven07", landlord: "Acme" } });
    expect(merged).toMatchObject({ website: "https://example.com/seven07", landlord: "Acme" });
  });

  it("leaves buildings without details unchanged", () => {
    const [merged] = mergeBuildingDetails([seven07], {});
    expect(merged).toMatchObject({ website: "https://liveseven07.com", details: {} });
  });
});

describe("formatRentRange", () => {
  it("shows a range, a starting price, or nothing", () => {
    expect(formatRentRange({ rentPerPersonFrom: 899, rentPerPersonTo: 1349 })).toBe("$899 – $1,349 per person");
    expect(formatRentRange({ rentPerPersonFrom: 899 })).toBe("From $899 per person");
    expect(formatRentRange({})).toBeNull();
  });
});

describe("buildingLink", () => {
  it("opens the building's website when it has one", () => {
    expect(buildingLink(seven07)).toEqual({ url: "https://liveseven07.com", label: "Visit website ↗" });
  });

  it("falls back to a web search when there is no website or the link isn't a web address", () => {
    for (const website of [null, "javascript:alert(1)"]) {
      const link = buildingLink({ ...seven07, website });
      expect(link.url).toBe("https://www.google.com/search?q=Seven07%20apartments%20Champaign%20IL");
      expect(link.label).toBe("Search for this building ↗");
    }
  });
});

describe("buildingFacts", () => {
  it("lists what is known, including the walk to the Quad, and skips unknowns", () => {
    const [merged] = mergeBuildingDetails([seven07], { Seven07: { pets: "Cats allowed", checkedOn: "2026-10-08" } });
    const facts = buildingFacts(merged);
    expect(facts[0]).toBe("707 South Fourth Street, Champaign");
    expect(facts).toContain("13 floors");
    expect(facts.some((fact) => /min walk to the Main Quad/.test(fact))).toBe(true);
    expect(facts).toContain("Pets: Cats allowed");
    expect(facts).toContain("Details checked 2026-10-08");
    expect(facts.some((fact) => fact.startsWith("Furnished"))).toBe(false);
  });
});
