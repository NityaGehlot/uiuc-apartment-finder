/**
 * Downloads current listings from landlords whose sites run on AppFolio and saves them
 * to public/data/listings.json, which the web app loads. Run with: npm run fetch-listings
 *
 * AppFolio's robots.txt allows /listings and /listings/listings (later pages) and asks for
 * 10 seconds between requests, so we wait that long before every request after the first.
 */
import { mkdir, writeFile } from "node:fs/promises";
import type { Apartment } from "../src/apartment.ts";
import { isInChampaignUrbana } from "../src/distance.ts";
import { findNextPagePath, parseAppfolioListings } from "./parseAppfolio.ts";

/** Local landlords whose listings pages run on AppFolio. Each allows /listings in its robots.txt. */
const APPFOLIO_LANDLORDS = [
  { name: "Ramshaw", siteUrl: "https://ram.appfolio.com" },
  { name: "Smile Student Living", siteUrl: "https://fairlawn.appfolio.com" },
  { name: "Royse & Brinkmeyer", siteUrl: "https://roysebrinkmeyer.appfolio.com" },
  { name: "Weiner Companies", siteUrl: "https://weinercompanies.appfolio.com" },
];

const CRAWL_DELAY_MS = 10_000;
const OUTPUT_PATH = "public/data/listings.json";

/** Stops a landlord with a broken "next" link from being crawled forever. */
const MAX_PAGES_PER_LANDLORD = 10;

let requestCount = 0;

/** Fetches one page, waiting the crawl delay before every request except the very first. */
async function politeFetch(url: string): Promise<string> {
  if (requestCount > 0) {
    await new Promise((resolve) => setTimeout(resolve, CRAWL_DELAY_MS));
  }
  requestCount += 1;
  const response = await fetch(url, { headers: { "User-Agent": "uiuc-apartment-finder student project (CS 124)" } });
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}`);
  }
  return response.text();
}

async function fetchLandlord(name: string, siteUrl: string): Promise<Apartment[]> {
  const apartments: Apartment[] = [];
  let path: string | null = "/listings";
  for (let page = 1; path && page <= MAX_PAGES_PER_LANDLORD; page += 1) {
    const html = await politeFetch(siteUrl + path);
    apartments.push(...parseAppfolioListings(html, siteUrl, name));
    path = findNextPagePath(html, page);
  }
  return apartments;
}

async function main(): Promise<void> {
  const apartments: Apartment[] = [];
  for (const landlord of APPFOLIO_LANDLORDS) {
    // Some landlords also list places in other cities (Smile lists Peoria and Normal), so keep only C-U.
    const found = (await fetchLandlord(landlord.name, landlord.siteUrl)).filter(isInChampaignUrbana);
    console.log(`${landlord.name}: ${found.length} listings in Champaign-Urbana`);
    apartments.push(...found);
  }

  await mkdir("public/data", { recursive: true });
  const output = { fetchedAt: new Date().toISOString(), apartments };
  await writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2) + "\n");
  console.log(`Saved ${apartments.length} listings to ${OUTPUT_PATH}`);
}

await main();
