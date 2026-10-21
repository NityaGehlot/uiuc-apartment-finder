import { describe, expect, it } from "vitest";
import { addressKey, bestPageFor, type LandlordPage, pagesFromListHtml, pagesFromUrls } from "../scripts/landlordPages.ts";
import { robotsAllows } from "../scripts/robots.ts";

describe("addressKey", () => {
  it("reads addresses from text and from web address slugs the same way", () => {
    const fromText = addressKey("508 E. John St., Champaign, IL");
    const fromSlug = addressKey("/property-details/508-e-john-champaign");
    expect(fromText).toEqual({ number: "508", direction: "e", street: "john", city: "champaign" });
    expect(fromSlug).toEqual(fromText);
  });

  it("treats spelled-out and numbered streets alike", () => {
    expect(addressKey("509 South Fifth Street")).toEqual(addressKey("509 S 5th St"));
  });

  it("returns null when there is no street address", () => {
    expect(addressKey("Our Buildings | JSM Living")).toBeNull();
  });
});

describe("bestPageFor", () => {
  const page = (landlord: string, url: string, specific = true): LandlordPage => ({
    landlord,
    url,
    address: addressKey(url)!,
    specific,
  });

  it("matches a building to its landlord's page for that address", () => {
    const pages = [page("JSM Living", "https://jsm.example/508-e-john"), page("Ramshaw", "https://ramshaw.example/59-e-john")];
    expect(bestPageFor("508 East John Street, Champaign", pages)?.landlord).toBe("JSM Living");
  });

  it("never matches across cities", () => {
    const pages = [page("University Group", "https://ugroup.example/1007-w-clark-urbana")];
    expect(bestPageFor("1007 West Clark Street, Champaign", pages)).toBeNull();
    expect(bestPageFor("1007 West Clark Street, Urbana", pages)?.landlord).toBe("University Group");
  });

  it("prefers a page about the building over a list page that mentions it", () => {
    const pages = [page("JSM Living", "https://jsm.example/list-508-e-john", false), page("JSM Living", "https://jsm.example/508-e-john")];
    expect(bestPageFor("508 E John St", pages)?.url).toBe("https://jsm.example/508-e-john");
  });

  it("gives no link when two landlords both claim the building", () => {
    const pages = [page("JSM Living", "https://jsm.example/508-e-john"), page("Ramshaw", "https://ramshaw.example/508-e-john")];
    expect(bestPageFor("508 E John St", pages)).toBeNull();
  });
});

describe("pagesFromListHtml and pagesFromUrls", () => {
  it("finds building links and plain-text addresses on a list page", () => {
    const html = '<a href="/node/1">508 E. John</a><p>Also at 59 E John St.</p>';
    const pages = pagesFromListHtml("JSM Living", "https://www.jsmliving.com/buildings", html);
    expect(pages[0]).toMatchObject({ url: "https://www.jsmliving.com/node/1", specific: true });
    expect(pages.some((found) => found.address.number === "59" && !found.specific)).toBe(true);
  });

  it("keeps only sitemap pages with an address in the web address", () => {
    const pages = pagesFromUrls("Smile", ["https://smile.example/property/1001-w-clark", "https://smile.example/about"]);
    expect(pages.map((found) => found.url)).toEqual(["https://smile.example/property/1001-w-clark"]);
  });
});

describe("robotsAllows", () => {
  const robots = "User-agent: Scrapy\nDisallow: /\n\nUser-agent: *\nDisallow: /search/\nAllow: /listings$\nDisallow: /listings\n";

  it("follows the general rules, ignoring groups for other named bots", () => {
    expect(robotsAllows(robots, "/buildings")).toBe(true);
    expect(robotsAllows(robots, "/search/units")).toBe(false);
  });

  it("lets the longest matching rule win, including an exact-path Allow", () => {
    expect(robotsAllows(robots, "/listings")).toBe(true);
    expect(robotsAllows(robots, "/listings/detail/1")).toBe(false);
  });
});
