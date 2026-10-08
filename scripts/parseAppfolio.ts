import { parse } from "node-html-parser";
import { type Apartment, guessRentIsPerPerson, parseFirstNumber } from "../src/apartment.ts";

/** The map pins AppFolio embeds in every listings page; they carry each listing's coordinates. */
interface AppfolioMarker {
  listing_id: number;
  latitude: number;
  longitude: number;
  default_photo_url?: string;
}

/**
 * Turns the HTML of an AppFolio "/listings" page into apartments.
 * Each listing card supplies the text details, and the embedded map markers supply coordinates.
 */
export function parseAppfolioListings(html: string, siteUrl: string, source: string): Apartment[] {
  const markersById = new Map(findMarkers(html).map((marker) => [marker.listing_id, marker]));
  const page = parse(html);
  const apartments: Apartment[] = [];

  for (const card of page.querySelectorAll(".js-listing-item")) {
    const listingId = Number(card.id.replace("listing_", ""));
    const marker = markersById.get(listingId);
    if (!marker) {
      continue; // Without coordinates we cannot place it on the map or measure walks.
    }

    const facts = readQuickFacts(card);
    const [bedrooms, bathrooms] = parseBedBath(facts.get("Bed / Bath"));
    const title = cleanText(card.querySelector(".js-listing-title")?.text);
    const monthlyRent = parseFirstNumber(facts.get("RENT"));
    const detailPath = card.querySelector(".js-link-to-detail")?.getAttribute("href");

    apartments.push({
      id: `${source}-${listingId}`,
      source,
      title,
      address: cleanText(card.querySelector(".js-listing-address")?.text),
      latitude: marker.latitude,
      longitude: marker.longitude,
      monthlyRent,
      rentIsPerPerson: guessRentIsPerPerson(title, monthlyRent, bedrooms),
      bedrooms,
      bathrooms,
      squareFeet: parseFirstNumber(facts.get("Square Feet")),
      available: facts.get("Available") ?? "",
      petPolicy: cleanText(card.querySelector(".js-listing-pet-policy")?.text).replace(/^Pet Policy:\s*/, ""),
      listingUrl: detailPath ? new URL(detailPath, siteUrl).toString() : null,
      photoUrl: marker.default_photo_url ?? null,
    });
  }
  return apartments;
}

/**
 * Returns the link to the next page of listings (e.g. "/listings/listings?page=2"), or null on the
 * last page. Landlords with many listings, like Smile, split them across pages.
 */
export function findNextPagePath(html: string, currentPage: number): string | null {
  const nextPage = currentPage + 1;
  const match = html.match(new RegExp(`href="(/listings/listings\\?page=${nextPage})"`));
  return match ? match[1] : null;
}

/** Reads the label/value pairs in a card's "quick facts" box, e.g. "RENT" -> "$1,300". */
function readQuickFacts(card: ReturnType<typeof parse>): Map<string, string> {
  const facts = new Map<string, string>();
  for (const item of card.querySelectorAll(".detail-box__item")) {
    const label = cleanText(item.querySelector("dt")?.text);
    facts.set(label, cleanText(item.querySelector("dd")?.text));
  }
  return facts;
}

/** "3 bd / 1.5 ba" -> [3, 1.5]; "Studio / 1 ba" -> [0, 1]. */
export function parseBedBath(text: string | undefined): [number | null, number | null] {
  if (!text) {
    return [null, null];
  }
  const [bedPart, bathPart] = text.split("/");
  const bedrooms = /studio/i.test(bedPart) ? 0 : parseFirstNumber(bedPart);
  return [bedrooms, parseFirstNumber(bathPart)];
}

function findMarkers(html: string): AppfolioMarker[] {
  const match = html.match(/markers:\s*(\[.*?\])\s*,\s*\n/s);
  return match ? (JSON.parse(match[1]) as AppfolioMarker[]) : [];
}

function cleanText(text: string | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}
