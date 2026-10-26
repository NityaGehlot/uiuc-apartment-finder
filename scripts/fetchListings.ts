/**
 * Reads floor plans and prices from Green Street Realty's building pages with Firecrawl and saves
 * them to public/data/listings.json, keyed by the building on the map.
 * Run with: npm run fetch-listings            (pages not read in the last 25 days)
 *           npm run fetch-listings -- --limit 2   (try just two pages first)
 *           npm run fetch-listings -- --refresh   (read every page again)
 *
 * Needs a free key in .env: FIRECRAWL_API_KEY (firecrawl.dev, 1,000 credits a month, no card).
 * Each page costs 5 credits. Only pages for buildings on our map are read, only where robots.txt
 * allows it, 10 seconds apart (the site's Crawl-delay), and with Firecrawl's basic proxy only, so
 * a site that blocks programs stays blocked.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { type BuildingListing, cleanFloorPlans, FLOOR_PLAN_PROMPT, FLOOR_PLAN_SCHEMA } from "../src/listings.ts";
import { bestPageFor, pagesFromUrls } from "./landlordPages.ts";
import { saveDataFile } from "./overpass.ts";
import { robotsAllows } from "./robots.ts";

const LANDLORD = "Green Street Realty";
const SITE = "https://www.greenstrealty.com";
const BUILDING_PAGE_PATH = "/properties/profile/";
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

/** Asks Firecrawl to read one page's floor plans. */
async function readFloorPlans(url: string, apiKey: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        formats: [{ type: "json", schema: FLOOR_PLAN_SCHEMA, prompt: FLOOR_PLAN_PROMPT }],
        onlyMainContent: true,
        proxy: "basic",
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
    const body = (await response.json()) as { success?: boolean; error?: string; data?: { json?: unknown } };
    if (!response.ok || !body.success) {
      throw new Error(body.error ?? `HTTP ${response.status}`);
    }
    return body.data?.json;
  }
}

function recentlyRead(listing: BuildingListing | undefined, today: Date): boolean {
  if (!listing) {
    return false;
  }
  const ageDays = (today.getTime() - new Date(listing.checkedOn).getTime()) / 86_400_000;
  return ageDays < REREAD_AFTER_DAYS;
}

async function main(): Promise<void> {
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey || apiKey.startsWith("paste")) {
    console.log("Add FIRECRAWL_API_KEY to .env first (free at firecrawl.dev, no credit card).");
    process.exitCode = 1;
    return;
  }
  const limitIndex = process.argv.indexOf("--limit");
  const limit = limitIndex >= 0 ? Number(process.argv[limitIndex + 1]) : Infinity;
  const refresh = process.argv.includes("--refresh");

  const { buildings } = await readJson<{ buildings: ApartmentBuilding[] }>("public/data/apartment-buildings.json");
  const saved = existsSync(LISTINGS_FILE) ? await readJson<{ listings: Record<string, BuildingListing> }>(LISTINGS_FILE) : { listings: {} };
  const listings = saved.listings;

  const robotsTxt = await fetchText(`${SITE}/robots.txt`);
  const sitemap = await fetchText(`${SITE}/sitemap.xml`);
  const pageUrls = [...new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim()))].filter(
    (url) => new URL(url).pathname.startsWith(BUILDING_PAGE_PATH),
  );
  const pages = pagesFromUrls(LANDLORD, pageUrls);

  const today = new Date();
  const toRead = buildings
    .map((building) => ({ building, page: bestPageFor(`${building.address} ${building.name}`, pages) }))
    .filter((entry): entry is { building: ApartmentBuilding; page: NonNullable<typeof entry.page> } => entry.page !== null)
    .filter(({ page }) => robotsAllows(robotsTxt, new URL(page.url).pathname))
    .filter(({ building }) => refresh || !recentlyRead(listings[building.id], today));

  // Some pages cover several buildings on the map (e.g. a complex), so each page is read only once.
  const allBuildingsByPage = new Map<string, typeof toRead>();
  for (const entry of toRead) {
    allBuildingsByPage.set(entry.page.url, [...(allBuildingsByPage.get(entry.page.url) ?? []), entry]);
  }
  const buildingsByPage = new Map([...allBuildingsByPage].slice(0, limit));
  console.log(`${pages.length} ${LANDLORD} building pages; ${buildingsByPage.size} to read now (${buildingsByPage.size * 5} credits).`);

  let readCount = 0;
  try {
    for (const [url, entries] of buildingsByPage) {
      if (readCount > 0) {
        await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_PAGES_MS));
      }
      readCount++;
      const names = entries.map(({ building }) => building.name).join(", ");
      try {
        const floorPlans = cleanFloorPlans(await readFloorPlans(url, apiKey));
        console.log(`  ${names}: ${floorPlans.length} floor plan${floorPlans.length === 1 ? "" : "s"}`);
        if (floorPlans.length) {
          for (const { building } of entries) {
            listings[building.id] = { landlord: LANDLORD, url, checkedOn: today.toISOString().slice(0, 10), floorPlans };
          }
        }
      } catch (error) {
        if (error instanceof StopReading) {
          throw error;
        }
        console.log(`  ${names}: couldn't read it (${(error as Error).message})`);
      }
    }
  } catch (error) {
    console.log(`Stopped early: ${(error as Error).message} Saving what was read so far.`);
  } finally {
    await saveDataFile("listings.json", { source: "Landlords' own websites, read with Firecrawl", listings });
  }
}

await main();
