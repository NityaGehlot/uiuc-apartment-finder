/**
 * Downloads Census median rent by neighborhood (census tract) around campus and saves it to
 * public/data/census-median-rent.geojson for the map's rent shading.
 * Needs a free key in .env: CENSUS_API_KEY (api.census.gov/data/key_signup.html).
 * Run with: npm run fetch-rents (once a year is enough; the survey updates yearly).
 */
import { existsSync } from "node:fs";
import { CHAMPAIGN_URBANA_BOUNDS } from "../src/distance.ts";
import { saveDataFile } from "./overpass.ts";
import { joinNeighborhoodRents, type TractFeature } from "./parseRentData.ts";

const STATE = "17";
const COUNTY = "019";
/** Newest American Community Survey 5-year release first; older ones are fallbacks. */
const ACS_YEARS = [2025, 2024, 2023];
/** 2020 census tract outlines, which the 5-year surveys use. */
const TRACTS_URL = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/10/query";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

/** A key from .env, or undefined when it's missing or still the "paste-your-…-here" placeholder. */
function readKey(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value && !value.startsWith("paste-") ? value : undefined;
}

async function getJson(url: string | URL): Promise<unknown> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`${new URL(url).host} answered HTTP ${response.status}`);
  }
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    // The Census API answers a missing or wrong key with a web page instead of data.
    throw new Error(`${new URL(url).host} sent a web page instead of data; check that the key in .env is right`);
  }
}

async function fetchNeighborhoodRents(key: string): Promise<void> {
  const tractsUrl = new URL(TRACTS_URL);
  tractsUrl.search = new URLSearchParams({
    where: `STATE='${STATE}' AND COUNTY='${COUNTY}'`,
    outFields: "GEOID,NAME",
    outSR: "4326",
    geometryPrecision: "5",
    f: "geojson",
  }).toString();
  const tracts = ((await getJson(tractsUrl)) as { features: TractFeature[] }).features.filter(isNearCampus);

  for (const year of ACS_YEARS) {
    const acsUrl = new URL(`https://api.census.gov/data/${year}/acs/acs5`);
    acsUrl.search = new URLSearchParams({
      get: "B25064_001E,B25064_001M", // median gross rent and its margin of error
      for: "tract:*",
      in: `state:${STATE} county:${COUNTY}`,
      key,
    }).toString();
    try {
      const rows = (await getJson(acsUrl)) as string[][];
      const features = joinNeighborhoodRents(tracts, rows);
      await saveDataFile("census-median-rent.geojson", {
        source: `U.S. Census Bureau, American Community Survey ${year - 4}–${year} 5-year estimates, table B25064`,
        type: "FeatureCollection",
        features,
      });
      console.log(`Census ${year}: median rent for ${features.filter((f) => f.properties.medianRent !== null).length} of ${features.length} tracts`);
      return;
    } catch (error) {
      console.log(`ACS ${year} not available (${String(error)}); trying an older release.`);
    }
  }
  throw new Error("No American Community Survey release could be downloaded.");
}

/** Keeps tracts with any corner inside the map's area, so the file stays small. */
function isNearCampus(tract: TractFeature): boolean {
  const { south, west, north, east } = CHAMPAIGN_URBANA_BOUNDS;
  const points = JSON.stringify(tract.geometry).match(/-?\d+\.\d+,-?\d+\.\d+/g) ?? [];
  return points.some((pair) => {
    const [longitude, latitude] = pair.split(",").map(Number);
    return latitude >= south && latitude <= north && longitude >= west && longitude <= east;
  });
}

const censusKey = readKey("CENSUS_API_KEY");
if (censusKey) {
  await fetchNeighborhoodRents(censusKey);
} else {
  console.log("Skipping Census: add CENSUS_API_KEY to .env (free at api.census.gov/data/key_signup.html).");
}
