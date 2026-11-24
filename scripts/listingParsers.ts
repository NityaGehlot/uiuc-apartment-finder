/**
 * Readers for each landlord's page text. Firecrawl charges 1 credit for a page's plain text and 5 for
 * having an AI read it, so we find the numbers ourselves. Each returns plans in the shape that
 * cleanFloorPlans (src/listings.ts) checks. A site that changes its layout gives 0 plans, which the
 * script reports, rather than wrong numbers.
 */

export interface RawFloorPlan {
  name?: string;
  building?: string;
  bedrooms?: number;
  bathrooms?: number;
  squareFeetMin?: number;
  squareFeetMax?: number;
  rentPerBedMin?: number;
  rentPerBedMax?: number;
  rentPerUnitMin?: number;
  rentPerUnitMax?: number;
  available?: string;
}

function toNumber(text: string | undefined): number | undefined {
  return text === undefined ? undefined : Number(text.replace(/,/g, ""));
}

/** "$1100-1137.50", "$895.00 - $980.00" or "1024-1028" as a low and high number. */
function numberRange(text: string): [number | undefined, number | undefined] {
  const match = text.match(/\$?([\d,]+(?:\.\d+)?)(?:\s*[-–]\s*\$?([\d,]+(?:\.\d+)?))?/);
  return [toNumber(match?.[1]), toNumber(match?.[2])];
}

function bedroomsFrom(text: string): number | undefined {
  if (/studio|efficiency/i.test(text)) {
    return 0;
  }
  return toNumber(text.match(/(\d+)\s*(?:BR|Bed|bd)/i)?.[1]);
}

/** The rows of a markdown table, each split into trimmed cells; "\|" inside a cell isn't a divider. */
function tableRows(markdown: string): string[][] {
  return markdown
    .split("\n")
    .filter((line) => line.startsWith("|") && !/^\|[\s|:-]*$/.test(line))
    // A link's title can hold a "|" ([Virtual Tour](url "External Link | url")), so links become just their text first.
    .map((line) => line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((cell) => cell.trim()));
}

/** Green Street: a table of Beds, Baths, Price, Availability, with square feet in a block below it. */
export function parseGreenStreet(markdown: string): RawFloorPlan[] {
  return tableRows(markdown)
    .filter((cells) => cells.length === 6 && cells[4].includes("$"))
    .map(([name, , beds, baths, price, available]) => {
      const perBed = price.match(/([^|\\]+)\/Bed/i)?.[1];
      const perUnit = perBed ? price.split("|")[1] : price;
      const [rentPerBedMin, rentPerBedMax] = perBed ? numberRange(perBed) : [undefined, undefined];
      const [rentPerUnitMin, rentPerUnitMax] = perUnit ? numberRange(perUnit) : [undefined, undefined];
      const squareFeet = markdown.match(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+SQ FT\\s+([\\d,]+(?:-[\\d,]+)?)`, "m"))?.[1];
      const [squareFeetMin, squareFeetMax] = squareFeet ? numberRange(squareFeet) : [undefined, undefined];
      return {
        name,
        bedrooms: bedroomsFrom(name) ?? toNumber(beds),
        bathrooms: toNumber(baths),
        squareFeetMin,
        squareFeetMax,
        rentPerBedMin,
        rentPerBedMax,
        rentPerUnitMin,
        rentPerUnitMax,
        available,
      };
    });
}

/** University Group: a table of Unit Type, Baths, Price per occupant, Availability. */
export function parseUniversityGroup(markdown: string): RawFloorPlan[] {
  const rows = tableRows(markdown);
  const header = rows.findIndex((cells) => cells[0] === "Unit Type");
  if (header < 0) {
    return [];
  }
  return rows.slice(header + 1).flatMap((cells) => {
    if (cells.length !== 4 || !cells[2].includes("$")) {
      return [];
    }
    const [unitType, baths, price, availability] = cells;
    const name = unitType.match(/\[([^\]]+)\]/)?.[1] ?? unitType;
    const [rentPerBedMin, rentPerBedMax] = numberRange(price);
    const term = availability.match(/Available ([A-Z][a-z]+ \d{4})/)?.[1];
    return [{
      name,
      bedrooms: bedroomsFrom(name),
      bathrooms: toNumber(baths),
      rentPerBedMin,
      rentPerBedMax,
      available: term ?? (/leased/i.test(availability) ? "Leased" : availability),
    }];
  });
}

/** MHM: lines under "Price Per Person" like "2 Bed/2 BathFrom $1,105/Person" or "3 Bed/2 Bath Loft LEASED!". */
export function parseMhm(markdown: string): RawFloorPlan[] {
  const section = markdown.split("Price Per Person")[1] ?? "";
  return section.split("\n").flatMap((line) => {
    const layout = line.match(/^(Studio|\d+ Bed)(?:\/([\d.]+) Bath)?/);
    const price = line.match(/\$([\d,]+)\/Person/)?.[1];
    const leased = /LEASED/.test(line);
    if (!layout || (!price && !leased)) {
      return [];
    }
    const name = line.split(/\s*(?:From\s*)?\$|LEASED/)[0].replace(/From$/, "").trim();
    return [{
      name,
      bedrooms: bedroomsFrom(layout[1]),
      bathrooms: toNumber(layout[2]),
      rentPerBedMin: toNumber(price),
      available: leased ? "Leased" : undefined,
    }];
  });
}

/** JSM: one page with a block per floor plan, each headed by its building's address. */
export function parseJsm(markdown: string): RawFloorPlan[] {
  return markdown.split(/^#### \[/m).slice(1).flatMap((block) => {
    const perPerson = block.match(/([$\d,.\s-]+)\/Person/)?.[1];
    const perUnit = block.match(/([$\d,.\s-]+)\/Unit/)?.[1];
    const bedrooms = toNumber(block.match(/^(\d+) Beds?/m)?.[1]);
    if (bedrooms === undefined || (!perPerson && !perUnit)) {
      return [];
    }
    const [rentPerBedMin, rentPerBedMax] = perPerson ? numberRange(perPerson) : [undefined, undefined];
    const [rentPerUnitMin, rentPerUnitMax] = perUnit ? numberRange(perUnit) : [undefined, undefined];
    return [{
      building: block.slice(0, block.indexOf("]")),
      bedrooms,
      bathrooms: toNumber(block.match(/^([\d.]+) Baths?/m)?.[1]),
      rentPerBedMin,
      rentPerBedMax,
      rentPerUnitMin,
      rentPerUnitMax,
      available: block.match(/^Available: (.+)$/m)?.[1].trim(),
    }];
  });
}

/** Seven07: cards like "Studio – Type 1 / Studio | 1 bth | 539 sqft / Starting at $1,990", per bed. */
export function parseSeven07(markdown: string): RawFloorPlan[] {
  const cards = markdown.matchAll(/\*\*([^*]+)\*\*[\s\\]*(Studio|\d+ bd)\s*(?:\\?\|\s*\d+ bd\s*)?\\?\|\s*([\d.]+) bth\s*\\?\|\s*(\d+) sqft(?:(?!\*\*)[\s\S])*?Starting at[\s\\]*\$([\d,]+)/g);
  return [...cards].map(([, name, layout, baths, squareFeet, price]) => ({
    name: name.trim(),
    bedrooms: bedroomsFrom(layout),
    bathrooms: toNumber(baths),
    squareFeetMin: toNumber(squareFeet),
    rentPerBedMin: toNumber(price),
  }));
}
