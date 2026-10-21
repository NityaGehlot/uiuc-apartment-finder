/**
 * Matching apartment buildings to the landlord pages that list them. Landlords' own sites name each
 * building by street address (in the page text or in the page's web address), so an address match
 * tells us who manages a building and where its page is.
 */

/** A street address reduced to what identifies it: "509 South Fifth Street" -> number 509, s, 5th. */
export interface AddressKey {
  number: string;
  direction: string;
  street: string;
  /** "champaign" or "urbana" when the text says so; many listings leave it out. */
  city: string | null;
}

const ORDINALS: Record<string, string> = {
  first: "1st",
  second: "2nd",
  third: "3rd",
  fourth: "4th",
  fifth: "5th",
  sixth: "6th",
  seventh: "7th",
  eighth: "8th",
  ninth: "9th",
};

/**
 * Reads the first address in a piece of text or a web address slug ("1007-w-clark-urbana").
 * Only addresses with a direction (N/S/E/W) count, which is how nearly every campus address is written.
 */
export function addressKey(text: string): AddressKey | null {
  const words = text.toLowerCase().replace(/[.,#/_-]+/g, " ");
  const match = words.match(/\b(\d{2,4})\s+(north|south|east|west|[nsew])\s+([a-z0-9]+)/);
  if (!match) {
    return null;
  }
  const city = words.match(/\b(champaign|urbana)\b/)?.[1] ?? null;
  return { number: match[1], direction: match[2][0], street: ORDINALS[match[3]] ?? match[3], city };
}

/** Same building: same number, direction, and street, and not two different cities. */
export function sameAddress(a: AddressKey, b: AddressKey): boolean {
  const citiesAgree = !a.city || !b.city || a.city === b.city;
  return a.number === b.number && a.direction === b.direction && a.street === b.street && citiesAgree;
}

/** A page on a landlord's site about one address. */
export interface LandlordPage {
  landlord: string;
  url: string;
  address: AddressKey;
  /** True for a page about that building; false for a list page that merely mentions it. */
  specific: boolean;
}

/** Building pages whose web address contains a street address (from a sitemap). */
export function pagesFromUrls(landlord: string, urls: string[]): LandlordPage[] {
  return urls.flatMap((url) => {
    const address = addressKey(new URL(url).pathname);
    return address ? [{ landlord, url, address, specific: true }] : [];
  });
}

/**
 * Addresses on a landlord's property list page: a link whose text or target names an address
 * points to that building's own page; an address in plain text points to the list page itself.
 */
export function pagesFromListHtml(landlord: string, pageUrl: string, html: string): LandlordPage[] {
  const pages: LandlordPage[] = [];
  for (const link of html.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const address = addressKey(`${link[2].replace(/<[^>]+>/g, " ")} ${safeDecode(link[1])}`);
    if (address) {
      pages.push({ landlord, url: new URL(link[1], pageUrl).href, address, specific: true });
    }
  }
  for (const text of html.replace(/<[^>]+>/g, " ").matchAll(/\b\d{2,4}\s+[NSEW]\.?\s+[A-Za-z0-9]+/g)) {
    const address = addressKey(text[0]);
    if (address) {
      pages.push({ landlord, url: pageUrl, address, specific: false });
    }
  }
  return pages;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Picks the best landlord page for a building's address: a page about that building beats a list
 * page. Returns null when no landlord lists it, or when two landlords' building pages disagree
 * (better no link than possibly the wrong landlord).
 */
export function bestPageFor(buildingAddress: string, pages: LandlordPage[]): LandlordPage | null {
  const address = addressKey(buildingAddress);
  if (!address) {
    return null;
  }
  const candidates = pages.filter((page) => sameAddress(page.address, address));
  const specific = candidates.filter((page) => page.specific);
  const landlords = new Set(specific.map((page) => page.landlord));
  if (landlords.size > 1) {
    return null;
  }
  return specific[0] ?? candidates[0] ?? null;
}
