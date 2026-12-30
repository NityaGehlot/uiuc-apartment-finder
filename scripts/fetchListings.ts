/**
 * Reads floor plans and prices from landlords' own websites with Firecrawl and saves them to
 * public/data/listings.json, keyed by the building on the map.
 * Run with: npm run fetch-listings                  (pages not read in the last 25 days)
 *           npm run fetch-listings -- --limit 2     (try just two pages first)
 *           npm run fetch-listings -- --only Seven07  (one source; a word from its landlord name)
 *           npm run fetch-listings -- --refresh     (read every page again)
 *
 * Needs a free key in .env: FIRECRAWL_API_KEY (firecrawl.dev, 1,000 credits a month, no card).
 * Each page costs 1 credit: we ask for its plain text and find the numbers ourselves (scripts/listingParsers.ts). Only pages for buildings on our map are read, only where robots.txt
 * allows it, 10 seconds apart, and with Firecrawl's basic proxy only, so a site that blocks programs
 * stays blocked.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { findAmenities } from "../src/amenities.ts";
import { findUtilities, type LandlordUtilities } from "../src/landlordUtilities.ts";
import { type BuildingListing, cleanFloorPlans } from "../src/listings.ts";
import { bestPageFor, pagesFromUrls } from "./landlordPages.ts";
import { parseBurnham310, parseGreenStreet, parseIlliniTower, parseJsm, parseMhm, parseOctave, parseSeven07, parseUniversityGroup, type RawFloorPlan } from "./listingParsers.ts";
import { plansByBuilding, type ListingSource, sourceOrigin } from "./listingSources.ts";
import { saveDataFile } from "./overpass.ts";
import { robotsAllows } from "./robots.ts";

/** Where each landlord lists its floor plans. Sites whose terms or robots.txt say no aren't here. */
const SOURCES: ListingSource[] = [
  { kind: "buildingPages", landlord: "Green Street Realty", sitemap: "https://www.greenstrealty.com/sitemap.xml", pathPrefix: "/properties/profile/", parse: parseGreenStreet },
  { kind: "buildingPages", landlord: "MHM Properties", sitemap: "https://www.mhmproperties.com/property-sitemap.xml", pathPrefix: "/property/", parse: parseMhm },
  { kind: "buildingPages", landlord: "University Group", sitemap: "https://ugroupcu.com/sitemap.xml", pathPrefix: "/property-details/", parse: parseUniversityGroup, waitForMs: 3000, utilities: { included: [], youPay: ["electric", "gas", "internet", "water"], fee: null } }, // ugroupcu.com/utilities, read 2026-12-30
  { kind: "allBuildingsOnOnePage", landlord: "JSM Living", url: "https://www.jsmliving.com/search-available-units", parse: parseJsm },
  { kind: "oneBuilding", landlord: "Seven07", url: "https://liveseven07.com/floor-plans/", buildingName: "Seven07", parse: parseSeven07, waitForMs: 4000 },
  { kind: "oneBuilding", landlord: "Burnham 310", url: "https://burnham310.com/floor-plans/", buildingName: "Burnham 310", parse: parseBurnham310, waitForMs: 5000 },
  { kind: "oneBuilding", landlord: "Octave", url: "https://liveatoctave.com/floor-plans/", buildingName: "Octave", parse: parseOctave, waitForMs: 5000 },
  { kind: "oneBuilding", landlord: "Illini Tower", url: "https://www.illinitoweruiuc.com/apartments", buildingName: "Illini Tower", parse: parseIlliniTower, waitForMs: 5000 },
];

const PAUSE_BETWEEN_PAGES_MS = 10_000;
const REREAD_AFTER_DAYS = 25;
const LISTINGS_FILE = "public/data/listings.json";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

/** A problem that would fail every page (no credits, bad key), so we stop instead of trying the rest. */
class StopReading extends Error {}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return response.text();
}

/** Asks Firecrawl for one page's text, after giving it time to load. */
async function readPageText(url: string, apiKey: string, waitForMs = 0): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        formats: ["markdown"],
        onlyMainContent: true,
        proxy: "basic",
        waitFor: waitForMs,
      }),
    });
    if (response.status === 402) {
      throw new StopReading("Firecrawl is out of credits for this month.");
    }
    if (response.status === 401) {
      throw new StopReading("Firecrawl didn't accept the key. Check FIRECRAWL_API_KEY in .env.");
    }
    if (response.status === 429 && attempt < 3) {
      console.log("  Firecrawl asked us to slow down; waiting a minute…");
      await new Promise((resolve) => setTimeout(resolve, 60_000));
      continue;
    }
    const body = (await response.json()) as { success?: boolean; error?: string; data?: { markdown?: string } };
    if (!response.ok || !body.success) {
      throw new Error(body.error ?? `HTTP ${response.status}`);
    }
    return body.data?.markdown ?? "";
  }
}

function recentlyRead(listing: BuildingListing | undefined, today: Date): boolean {
  if (!listing) {
    return false;
  }
  const ageDays = (today.getTime() - new Date(listing.checkedOn).getTime()) / 86_400_000;
  return ageDays < REREAD_AFTER_DAYS;
}

/** One Firecrawl read: a page, and how to turn its answer into listings for buildings on the map. */
interface PlannedRead {
  landlord: string;
  url: string;
  names: string;
  waitForMs?: number;
  toListings: (markdown: string) => [ApartmentBuilding, RawFloorPlan[]][];
  /** Whether the page is about its building alone, so what it says about amenities and utilities is that building's. */
  ownPage: boolean;
  /** Who pays for utilities in all this landlord's buildings, when its site says so once. */
  utilities?: LandlordUtilities;
}

/** Works out which pages a source needs read, skipping what robots.txt forbids or was read recently. */
async function plannedReads(
  source: ListingSource,
  buildings: ApartmentBuilding[],
  listings: Record<string, BuildingListing>,
  refresh: boolean,
  today: Date,
): Promise<PlannedRead[]> {
  const robotsTxt = await fetchText(`${sourceOrigin(source)}/robots.txt`);
  const isAllowed = (url: string) => robotsAllows(robotsTxt, new URL(url).pathname);
  const isStale = (building: ApartmentBuilding) => refresh || !recentlyRead(listings[building.id], today);

  if (source.kind === "oneBuilding") {
    const matches = buildings.filter((building) => building.name === source.buildingName);
    if (!isAllowed(source.url) || !matches.some(isStale)) {
      return [];
    }
    return [{
      landlord: source.landlord,
      url: source.url,
      names: source.buildingName,
      waitForMs: source.waitForMs,
      toListings: (markdown) => matches.map((building) => [building, source.parse(markdown)]),
      ownPage: true,
    }];
  }

  if (source.kind === "allBuildingsOnOnePage") {
    if (!isAllowed(source.url)) {
      return [];
    }
    return [{
      landlord: source.landlord,
      url: source.url,
      names: `all ${source.landlord} buildings`,
      toListings: (markdown) => plansByBuilding(source.parse(markdown), buildings),
      // A page about all of a landlord's buildings: its amenity talk isn't about any one of them.
      ownPage: false,
    }];
  }

  const sitemap = await fetchText(source.sitemap);
  const pageUrls = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim()))].filter((url) => {
    const { pathname } = new URL(url);
    return pathname.startsWith(source.pathPrefix) && pathname !== source.pathPrefix && isAllowed(url);
  });
  const pages = pagesFromUrls(source.landlord, pageUrls);
  // Some pages cover several buildings on the map (e.g. a complex), so each page is read only once.
  const buildingsByPage = new Map<string, ApartmentBuilding[]>();
  for (const building of buildings) {
    const page = bestPageFor(`${building.address} ${building.name}`, pages);
    if (page && isStale(building)) {
      buildingsByPage.set(page.url, [...(buildingsByPage.get(page.url) ?? []), building]);
    }
  }
  return [...buildingsByPage].map(([url, pageBuildings]) => ({
    landlord: source.landlord,
    url,
    names: pageBuildings.map((building) => building.name).join(", "),
    waitForMs: source.waitForMs,
    toListings: (markdown) => pageBuildings.map((building) => [building, source.parse(markdown)]),
    ownPage: true,
    utilities: source.utilities,
  }));
}

async function main(): Promise<void> {
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey || apiKey.startsWith("paste")) {
    console.log("Add FIRECRAWL_API_KEY to .env first (free at firecrawl.dev, no credit card).");
    process.exitCode = 1;
    return;
  }
  const optionAfter = (flag: string) => {
    const index = process.argv.indexOf(flag);
    return index >= 0 ? process.argv[index + 1] : undefined;
  };
  const limit = Number(optionAfter("--limit") ?? Infinity);
  const only = optionAfter("--only")?.toLowerCase();
  const refresh = process.argv.includes("--refresh");

  const { buildings } = await readJson<{ buildings: ApartmentBuilding[] }>("public/data/apartment-buildings.json");
  const saved = existsSync(LISTINGS_FILE) ? await readJson<{ listings: Record<string, BuildingListing> }>(LISTINGS_FILE) : { listings: {} };
  const listings = saved.listings;
  const today = new Date();

  const reads: PlannedRead[] = [];
  for (const source of SOURCES.filter((candidate) => !only || candidate.landlord.toLowerCase().includes(only))) {
    try {
      reads.push(...(await plannedReads(source, buildings, listings, refresh, today)));
    } catch (error) {
      console.log(`Skipping ${source.landlord}: ${(error as Error).message}`);
    }
  }
  const toRead = reads.slice(0, limit);
  console.log(`${toRead.length} pages to read now (${toRead.length} credits).`);

  try {
    for (const [index, read] of toRead.entries()) {
      if (index > 0) {
        await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_PAGES_MS));
      }
      try {
        const markdown = await readPageText(read.url, apiKey, read.waitForMs);
        const amenities = read.ownPage ? findAmenities(markdown) : [];
        const utilities = (read.ownPage ? findUtilities(markdown) : null) ?? read.utilities;
        let planCount = 0;
        for (const [building, buildingPlans] of read.toListings(markdown)) {
          const floorPlans = cleanFloorPlans(buildingPlans);
          planCount += floorPlans.length;
          if (floorPlans.length) {
            listings[building.id] = {
              landlord: read.landlord,
              url: read.url,
              checkedOn: today.toISOString().slice(0, 10),
              floorPlans,
              ...(amenities.length ? { amenities } : {}),
              ...(utilities ? { utilities } : {}),
            };
          }
        }
        console.log(`  ${read.names}: ${planCount} floor plan${planCount === 1 ? "" : "s"}${amenities.length ? `; ${amenities.join(", ")}` : ""}`);
      } catch (error) {
        if (error instanceof StopReading) {
          throw error;
        }
        console.log(`  ${read.names}: couldn't read it (${(error as Error).message})`);
      }
    }
  } catch (error) {
    console.log(`Stopped early: ${(error as Error).message} Saving what was read so far.`);
  } finally {
    await saveDataFile("listings.json", { source: "Landlords' own websites, read with Firecrawl", listings });
  }
}

await main();
