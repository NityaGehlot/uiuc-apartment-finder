/**
 * Opens every apartment building's website once and reports which links work, which are broken,
 * and which now land somewhere else. When a building's own page is gone, it also checks the
 * landlord's homepage, so the app can link there instead. Writes public/data/link-check.json.
 * Run with: npm run check-links
 *
 * Each address is opened once (shared links and homepages are only checked once), the same as a
 * person clicking the link, with a short pause between requests.
 */
import { readFile } from "node:fs/promises";
import {
  type ApartmentBuilding,
  applyLandlordPages,
  type BuildingDetails,
  type LandlordPageMatch,
  mergeBuildingDetails,
} from "../src/apartmentBuilding.ts";
import { classifyFailure, classifyPage, isRetryable, type LinkVerdict } from "./linkCheck.ts";
import { saveDataFile } from "./overpass.ts";

const PAUSE_BETWEEN_REQUESTS_MS = 1000;
const TIMEOUT_MS = 12_000;
/** A normal browser identity plus our project name; some sites refuse requests that don't look like a browser. */
const USER_AGENT = "Mozilla/5.0 (compatible; uiuc-apartment-finder link check; CS 124 student project)";

type CheckedLink = LinkVerdict & { finalUrl: string };

const checkedLinks = new Map<string, Promise<CheckedLink>>();
let requestCount = 0;

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

/** Opens a link once; asking about the same link again reuses the first answer. */
function checkLink(url: string): Promise<CheckedLink> {
  let result = checkedLinks.get(url);
  if (!result) {
    result = openLink(url);
    checkedLinks.set(url, result);
  }
  return result;
}

/** Waits before each retry; a short internet hiccup on our side shouldn't mark a working site dead. */
const RETRY_DELAYS_MS = [5_000, 15_000];

async function openLink(url: string): Promise<CheckedLink> {
  let result = await openLinkOnce(url);
  for (const delay of RETRY_DELAYS_MS) {
    if (!isRetryable(result, result.gotResponse)) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    result = await openLinkOnce(url);
  }
  const { gotResponse: _gotResponse, ...checked } = result;
  return checked;
}

async function openLinkOnce(url: string): Promise<CheckedLink & { gotResponse: boolean }> {
  if (requestCount > 0) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_REQUESTS_MS));
  }
  requestCount += 1;
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
    });
    const html = await response.text();
    return { ...classifyPage(url, response.status, response.url, html), finalUrl: response.url, gotResponse: true };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    const code = (error as { cause?: { code?: string } }).cause?.code;
    return { ...classifyFailure(code, timedOut), finalUrl: url, gotResponse: false };
  }
}

/** "https://www.ugroupcu.com/property/x.html" -> "https://www.ugroupcu.com/" */
function homepageOf(url: string): string {
  return `${new URL(url).origin}/`;
}

const { buildings } = await readJson<{ buildings: ApartmentBuilding[] }>("public/data/apartment-buildings.json");
const { buildings: details } = await readJson<{ buildings: Record<string, BuildingDetails> }>("public/data/building-details.json");
const { matches: landlordPages } = await readJson<{ matches: Record<string, LandlordPageMatch> }>("public/data/landlord-pages.json").catch(() => ({
  matches: {},
}));
// The same order the app uses: OpenStreetMap, then landlord pages, then details typed in by hand.
const withWebsites = mergeBuildingDetails(applyLandlordPages(buildings, landlordPages), details).filter((building) => building.website);

const results: Record<string, CheckedLink & { url: string; homepageUrl?: string }> = {};
for (const building of withWebsites) {
  const url = building.website!;
  const verdict = await checkLink(url);
  const result: CheckedLink & { url: string; homepageUrl?: string } = { ...verdict, url };
  const isDead = verdict.status === "broken" || verdict.status === "not-found-page";
  if (isDead && homepageOf(url) !== url) {
    const homepage = await checkLink(homepageOf(url));
    // Only a homepage that clearly works is offered instead; a refused or uncertain one isn't.
    if (homepage.status === "ok") {
      result.homepageUrl = homepage.finalUrl;
    }
  }
  results[building.id] = result;
  const note = "reason" in verdict ? ` - ${verdict.reason}` : "";
  const fallback = result.homepageUrl ? ` -> landlord homepage ${result.homepageUrl}` : "";
  console.log(`${verdict.status.padEnd(16)} ${building.name} (${url})${note}${fallback}`);
}

const counts = Object.values(results).reduce<Record<string, number>>((tally, result) => {
  tally[result.status] = (tally[result.status] ?? 0) + 1;
  return tally;
}, {});
const homepageFallbacks = Object.values(results).filter((result) => result.homepageUrl).length;
await saveDataFile("link-check.json", { results });
console.log(`\nChecked ${withWebsites.length} buildings (${requestCount} requests):`, counts, `| dead links with a working landlord homepage: ${homepageFallbacks}`);
