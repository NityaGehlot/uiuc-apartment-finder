import { describe, expect, it } from "vitest";
import { type ApartmentBuilding, applyLandlordPages, applyLinkCheck, buildingLink, formatRentRange, mergeBuildingDetails, streetViewUrl } from "../src/apartmentBuilding.ts";
import { buildingFacts } from "../src/buildingDetails.ts";

const seven07: ApartmentBuilding = {
  id: "seven07|707 south fourth street",
  name: "Seven07",
  addressOnly: false,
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

  it("lets a typed-in floor count, or none, replace a wrong one from OpenStreetMap", () => {
    expect(mergeBuildingDetails([seven07], { Seven07: { floors: 14 } })[0].floors).toBe(14);
    expect(mergeBuildingDetails([seven07], { Seven07: { floors: null } })[0].floors).toBeNull();
    expect(mergeBuildingDetails([seven07], { Seven07: {} })[0].floors).toBe(13);
  });

  it("lets a typed-in website and landlord replace OpenStreetMap's", () => {
    const [merged] = mergeBuildingDetails([seven07], { Seven07: { website: "https://example.com/seven07", landlord: "Acme" } });
    expect(merged).toMatchObject({ website: "https://example.com/seven07", landlord: "Acme" });
  });

  it("removes a link a person marked dead with website: null", () => {
    const [merged] = mergeBuildingDetails([seven07], { Seven07: { website: null } });
    expect(merged.website).toBeNull();
    expect(buildingLink(merged).label).toBe("Search for this building");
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
  const searched = (url: string) => new URL(url).searchParams.get("q");

  it("opens the building's website when it has one", () => {
    expect(buildingLink(seven07)).toEqual({ url: "https://liveseven07.com", label: "Visit website" });
  });

  it("falls back to a web search when there is no website or the link isn't a web address", () => {
    for (const website of [null, "javascript:alert(1)"]) {
      const link = buildingLink({ ...seven07, website });
      expect(searched(link.url)).toBe("Seven07 apartments, 707 South Fourth Street, Champaign, IL");
      expect(link.label).toBe("Search for this building");
    }
  });

  it("searches the building's own city, and just the address when that's all it has", () => {
    const carriageWay = { ...seven07, website: null, name: "Carriage Way", address: "302 South Busey Avenue, Urbana" };
    expect(searched(buildingLink(carriageWay).url)).toBe("Carriage Way apartments, 302 South Busey Avenue, Urbana, IL");
    const noName = { ...seven07, website: null, name: "1003 W Clark St", addressOnly: true, address: "1003 West Clark Street, Urbana" };
    expect(searched(buildingLink(noName).url)).toBe("apartments, 1003 West Clark Street, Urbana, IL");
    expect(searched(buildingLink({ ...seven07, website: null, name: "Campus Centre", address: "" }).url)).toBe("Campus Centre apartments, Champaign-Urbana, IL");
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

describe("applyLinkCheck", () => {
  const check = (status: string, finalUrl = "https://liveseven07.com") => ({
    [seven07.id]: { status: status as "ok", url: "https://liveseven07.com", finalUrl },
  });

  it("drops dead links so the popup offers a web search instead", () => {
    for (const status of ["broken", "not-found-page"]) {
      const [checked] = applyLinkCheck([seven07], check(status));
      expect(checked.website).toBeNull();
      expect(buildingLink(checked).label).toBe("Search for this building");
    }
  });

  it("links to the landlord's homepage when the building's own page is gone but the homepage works", () => {
    const results = { [seven07.id]: { status: "broken" as const, url: "https://liveseven07.com", finalUrl: "", homepageUrl: "https://landlord.example.com/" } };
    const [checked] = applyLinkCheck([seven07], results);
    expect(checked.website).toBe("https://landlord.example.com/");
    expect(buildingLink(checked).label).toBe("Landlord's website");
  });

  it("follows links that moved and keeps ones that work", () => {
    expect(applyLinkCheck([seven07], check("moved", "https://new.example.com/"))[0].website).toBe("https://new.example.com/");
    expect(applyLinkCheck([seven07], check("ok"))[0].website).toBe("https://liveseven07.com");
    expect(applyLinkCheck([seven07], check("check-in-browser"))[0].website).toBe("https://liveseven07.com");
  });

  it("ignores an old result once the link was changed by hand", () => {
    const changed = { ...seven07, website: "https://example.com/fixed-by-hand" };
    expect(applyLinkCheck([changed], check("broken"))[0].website).toBe("https://example.com/fixed-by-hand");
  });
});

describe("applyLandlordPages", () => {
  it("links a building to its page on its landlord's site and records the landlord", () => {
    const unnamed = { ...seven07, id: "508 e john st|508 east john street", name: "508 E John St", website: null };
    const [matched] = applyLandlordPages([unnamed], { [unnamed.id]: { landlord: "JSM Living", url: "https://www.jsmliving.com/node/130077" } });
    expect(matched).toMatchObject({ website: "https://www.jsmliving.com/node/130077", landlord: "JSM Living" });
    expect(buildingLink(matched).label).toBe("Visit website");
  });

  it("lets a link typed in by hand win over a landlord match", () => {
    const [matched] = applyLandlordPages([seven07], { [seven07.id]: { landlord: "Some Landlord", url: "https://landlord.example/707" } });
    const [final] = mergeBuildingDetails([matched], { Seven07: { website: "https://liveseven07.com" } });
    expect(final.website).toBe("https://liveseven07.com");
  });
});

describe("streetViewUrl", () => {
  it("opens Google's street-level view at the place's coordinates", () => {
    expect(streetViewUrl({ latitude: 40.1104, longitude: -88.2408 })).toBe(
      "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=40.1104,-88.2408",
    );
  });
});
