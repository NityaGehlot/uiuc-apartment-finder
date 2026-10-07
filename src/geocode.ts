import type { LatLng } from "./distance.ts";

/**
 * Looks up map coordinates for an address with OpenStreetMap's free Nominatim service.
 * Searches are limited to the Champaign-Urbana area so "309 E Green St" finds the right one.
 * Nominatim's usage policy allows about one request per second, which one form submit stays under.
 */
const CHAMPAIGN_URBANA_BOUNDS = "-88.33,40.16,-88.15,40.06"; // west, north, east, south

export async function findAddress(address: string): Promise<LatLng | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q: address,
    format: "json",
    limit: "1",
    countrycodes: "us",
    viewbox: CHAMPAIGN_URBANA_BOUNDS,
    bounded: "1",
  }).toString();

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Address lookup failed (HTTP ${response.status})`);
  }
  const results = (await response.json()) as { lat: string; lon: string }[];
  if (results.length === 0) {
    return null;
  }
  return { latitude: Number(results[0].lat), longitude: Number(results[0].lon) };
}
