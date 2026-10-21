/**
 * Finds each apartment building's page on its landlord's own website, by matching street addresses
 * from landlords' property lists and sitemaps (files sites publish so programs can find their pages).
 * Saves public/data/landlord-pages.json, which the map uses for building links.
 * Run with: npm run match-landlords
 *
 * Every request is allowed by the site's robots.txt, sent one at a time with a pause in between.
 * Green Street Realty is left out on purpose: its robots.txt blocks scraping tools by name, so we
 * only link to its homepage (see PLAN.md).
 */
import { readFile } from "node:fs/promises";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { bestPageFor, type LandlordPage, pagesFromListHtml, pagesFromUrls } from "./landlordPages.ts";
import { saveDataFile } from "./overpass.ts";
import { robotsAllows } from "./robots.ts";

interface LandlordSite {
  name: string;
  origin: string;
  /** Pages that list the landlord's buildings by address. */
  listPages?: string[];
  /** Read the sitemap for building pages with addresses in their web address. */
  useSitemap?: boolean;
}

const LANDLORDS: LandlordSite[] = [
  { name: "JSM Living", origin: "https://www.jsmliving.com", listPages: ["https://www.jsmliving.com/buildings"] },
  { name: "Ramshaw", origin: "https://ramshaw.com", listPages: ["https://ramshaw.com/apartments-uiuc-campus/"], useSitemap: true },
  {
    name: "Roland Realty",
    origin: "https://www.roland-realty.com",
    listPages: ["https://www.roland-realty.com/for-rent/available-fall/all-unit-listings"],
    useSitemap: true,
  },
  { name: "University Group", origin: "https://ugroupcu.com", useSitemap: true },
  { name: "Smile Student Living", origin: "https://www.smilestudentliving.com", useSitemap: true },
  { name: "MHM Properties", origin: "https://www.mhmproperties.com", useSitemap: true },
  { name: "Royse & Brinkmeyer", origin: "https://www.roysebrinkmeyer.com", useSitemap: true },
  { name: "Joe Allan Properties", origin: "https://www.joeallanproperties.com", useSitemap: true },
  { name: "Campustown Rentals", origin: "https://campustownrentals.com", listPages: ["https://campustownrentals.com/"] },
  { name: "JSJ Management", origin: "https://www.jsjmanagement.com", listPages: ["https://www.jsjmanagement.com/"] },
  { name: "Johnson Rentals", origin: "https://johnsonrentals.com", listPages: ["https://johnsonrentals.com/"] },
];

const USER_AGENT = "Mozilla/5.0 (compatible; uiuc-apartment-finder; CS 124 student project)";
const PAUSE_MS = 1000;
/** Big sites split their sitemap into many files; this many is plenty for a landlord's buildings. */
const MAX_SITEMAP_FILES = 15;

const robotsByOrigin = new Map<string, string>();

async function politeGet(url: string): Promise<string> {
  const { origin, pathname } = new URL(url);
  if (!robotsByOrigin.has(origin)) {
    robotsByOrigin.set(origin, await fetchText(`${origin}/robots.txt`));
  }
  if (!robotsAllows(robotsByOrigin.get(origin)!, pathname)) {
    console.log(`  skipped ${url}: robots.txt disallows it`);
    return "";
  }
  return fetchText(url);
}

async function fetchText(url: string): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  try {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
    return response.ok ? await response.text() : "";
  } catch {
    return "";
  }
}

async function sitemapUrls(origin: string): Promise<string[]> {
  if (!robotsByOrigin.has(origin)) {
    robotsByOrigin.set(origin, await fetchText(`${origin}/robots.txt`));
  }
  const declared = [...robotsByOrigin.get(origin)!.matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map((match) => match[1]);
  const queue = declared.length > 0 ? declared : [`${origin}/sitemap.xml`];
  const read = new Set<string>();
  const pages: string[] = [];
  while (queue.length > 0 && read.size < MAX_SITEMAP_FILES) {
    const sitemap = queue.shift()!;
    if (read.has(sitemap)) {
      continue;
    }
    read.add(sitemap);
    for (const match of (await politeGet(sitemap)).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      const url = match[1].replace(/&amp;/g, "&");
      (/\.xml(\?|$)/.test(url) ? queue : pages).push(url);
    }
  }
  return pages;
}

const landlordPages: LandlordPage[] = [];
for (const landlord of LANDLORDS) {
  const before = landlordPages.length;
  for (const listPage of landlord.listPages ?? []) {
    landlordPages.push(...pagesFromListHtml(landlord.name, listPage, await politeGet(listPage)));
  }
  if (landlord.useSitemap) {
    landlordPages.push(...pagesFromUrls(landlord.name, await sitemapUrls(landlord.origin)));
  }
  console.log(`${landlord.name}: ${landlordPages.length - before} address mentions`);
}

const { buildings } = JSON.parse(await readFile("public/data/apartment-buildings.json", "utf8")) as { buildings: ApartmentBuilding[] };
const matches: Record<string, { landlord: string; url: string }> = {};
for (const building of buildings) {
  const page = bestPageFor(building.address, landlordPages);
  if (page) {
    matches[building.id] = { landlord: page.landlord, url: page.url };
  }
}
await saveDataFile("landlord-pages.json", { matches });
console.log(`\nMatched ${Object.keys(matches).length} of ${buildings.length} buildings to a landlord page.`);
