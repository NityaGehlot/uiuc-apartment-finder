/**
 * Downloads current listings from landlords whose sites run on AppFolio and saves them
 * to public/data/listings.json, which the web app loads. Run with: npm run fetch-listings
 *
 * AppFolio's robots.txt allows /listings and asks for 10 seconds between requests,
 * so we fetch one page per landlord and wait between landlords.
 */
import { mkdir, writeFile } from "node:fs/promises";
import type { Apartment } from "../src/apartment.ts";
import { parseAppfolioListings } from "./parseAppfolio.ts";

const APPFOLIO_LANDLORDS = [{ name: "Ramshaw", siteUrl: "https://ram.appfolio.com" }];

const CRAWL_DELAY_MS = 10_000;
const OUTPUT_PATH = "public/data/listings.json";

async function fetchLandlord(name: string, siteUrl: string): Promise<Apartment[]> {
  const response = await fetch(`${siteUrl}/listings`, {
    headers: { "User-Agent": "uiuc-apartment-finder student project (CS 124)" },
  });
  if (!response.ok) {
    throw new Error(`${name}: listings page returned HTTP ${response.status}`);
  }
  return parseAppfolioListings(await response.text(), siteUrl, name);
}

async function main(): Promise<void> {
  const apartments: Apartment[] = [];
  for (const [index, landlord] of APPFOLIO_LANDLORDS.entries()) {
    if (index > 0) {
      await new Promise((resolve) => setTimeout(resolve, CRAWL_DELAY_MS));
    }
    const found = await fetchLandlord(landlord.name, landlord.siteUrl);
    console.log(`${landlord.name}: ${found.length} listings`);
    apartments.push(...found);
  }

  await mkdir("public/data", { recursive: true });
  const output = { fetchedAt: new Date().toISOString(), apartments };
  await writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2) + "\n");
  console.log(`Saved ${apartments.length} listings to ${OUTPUT_PATH}`);
}

await main();
