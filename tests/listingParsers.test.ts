import { describe, expect, it } from "vitest";
import { parseBurnham310, parseGreenStreet, parseIlliniTower, parseJsm, parseMhm, parseOctave, parseSeven07, parseUniversityGroup } from "../scripts/listingParsers.ts";
import { cleanFloorPlans } from "../src/listings.ts";

// Short pieces of each site's real page text, as Firecrawl returns it.
describe("parseGreenStreet", () => {
  const page = `|  |  | Beds | Baths | Price | Availability |
| --- | --- | --- | --- | --- | --- |
| 2 Bedroom |  | 2 | 2.0 | $1100-1137.50/Bed \\| $2200-2275 | August 2027 |
| 1 Bedroom |  | 1 | 1.0 | $1350 | August 2027 |
| 4 Bedroom |  | 4 | 2.0 | $600-700/Bed \\| $2400-2800 | Leased |

2 Bedroom

SQ FT

1024-1028

Beds
`;

  it("reads layouts, per-bed rent, square feet, and availability", () => {
    expect(parseGreenStreet(page)[0]).toMatchObject({
      name: "2 Bedroom",
      bedrooms: 2,
      bathrooms: 2,
      squareFeetMin: 1024,
      squareFeetMax: 1028,
      rentPerBedMin: 1100,
      rentPerBedMax: 1137.5,
      rentPerUnitMin: 2200,
      available: "August 2027",
    });
  });

  it("reads a layout with a Virtual Tour link whose hidden title has a | in it", () => {
    // As 209 E University Ave's page came back on 2026-11-22; these rows were being skipped.
    const withTours = `|  |  | Beds | Baths | Price | Availability |
| --- | --- | --- | --- | --- | --- |
| Studio | [Virtual Tour](https://my.matterport.com/show/?m=3me3ebMrHCw&brand=0 "External Link | https://my.matterport.com/show/?m=3me3ebMrHCw&brand=0") | studio | 1.0 | $1200 | August 2027 |
| 2 Bedroom | [Virtual Tour](https://my.matterport.com/show/?m=3me3ebMrHCw&brand=0 "External Link | https://my.matterport.com/show/?m=3me3ebMrHCw&brand=0") | 2 | 1.0 | $762.50-862.50/Bed \\| $1525-1725 | August 2027 |
| 1 Bedroom (Available Now) |  | 1 | 1.0 | $1350 | Available Now |
`;
    const plans = cleanFloorPlans(parseGreenStreet(withTours));
    expect(plans.map((plan) => [plan.name, plan.rentPerBedMin, plan.available])).toEqual([
      ["Studio", 1200, "August 2027"],
      ["1 Bedroom (Available Now)", 1350, "Available Now"],
      ["2 Bedroom", 762.5, "August 2027"],
    ]);
  });

  it("uses the unit price when no per-bed price is shown, and keeps Leased", () => {
    const plans = cleanFloorPlans(parseGreenStreet(page));
    expect(plans.find((plan) => plan.name === "1 Bedroom")).toMatchObject({ rentPerBedMin: 1350 });
    expect(plans.find((plan) => plan.name === "4 Bedroom")).toMatchObject({ rentPerBedMin: 600, rentPerBedMax: 700, available: "Leased" });
  });
});

describe("parseUniversityGroup", () => {
  const page = `| Unit Type | Baths | Price per occupant | Availability |
| --- | --- | --- | --- |
| [1BR A](https://ugroupcu.com/property-details/901-western-urbana#unit-tabs) | 1 | $1645.00 | Available August 2027 |
| [2BR A](https://ugroupcu.com/property-details/901-western-urbana#unit-tabs) | 2 | $1035.00 | Immediate Move-In : Move-In Today!, Available August 2027 |
| [Studio](https://ugroupcu.com/x#unit-tabs) | 1 | $900.00 | Fully Leased – Not Available |
`;

  it("reads each unit type's price per occupant", () => {
    expect(parseUniversityGroup(page)).toEqual([
      { name: "1BR A", bedrooms: 1, bathrooms: 1, rentPerBedMin: 1645, rentPerBedMax: undefined, available: "August 2027" },
      { name: "2BR A", bedrooms: 2, bathrooms: 2, rentPerBedMin: 1035, rentPerBedMax: undefined, available: "August 2027" },
      { name: "Studio", bedrooms: 0, bathrooms: 1, rentPerBedMin: 900, rentPerBedMax: undefined, available: "Leased" },
    ]);
  });

  it("ignores other tables", () => {
    expect(parseUniversityGroup("| Name | Phone |\n| Office | 123 |")).toEqual([]);
  });
});

describe("parseMhm", () => {
  it("reads per-person prices and leased layouts, however they're written", () => {
    const page = `## Price Per Person

1 Bed - Second FloorLEASED! [View Typical Unit](https://x)

2 Bed/2 BathFrom $1,105/Person [View Typical Unit](https://x)

2 Bed/1 Bath $825/Person (LAST UNIT!) [View Typical Unit](https://x)

3 Bed/2 Bath Loft From $785/Person [View Typical Unit](https://x)

4 bedroom/4 bathroom units available for roommate matching. $785/person
`;
    expect(parseMhm(page)).toEqual([
      { name: "1 Bed - Second Floor", bedrooms: 1, bathrooms: undefined, rentPerBedMin: undefined, available: "Leased" },
      { name: "2 Bed/2 Bath", bedrooms: 2, bathrooms: 2, rentPerBedMin: 1105, available: undefined },
      { name: "2 Bed/1 Bath", bedrooms: 2, bathrooms: 1, rentPerBedMin: 825, available: undefined },
      { name: "3 Bed/2 Bath Loft", bedrooms: 3, bathrooms: 2, rentPerBedMin: 785, available: undefined },
    ]);
  });
});

describe("parseJsm", () => {
  it("reads each block with its building, using the unit price when that's all there is", () => {
    const page = `Filters
#### [601 S. Sixth - Campus Center](https://www.jsmliving.com/node/130295)

RENT:

$895.00 - $980.00/Person

$2685-2940/Unit

3 Beds

2 Bath

Immediate Availability for Fall 2026!

Available: Fall 2026

#### [105 E. Chalmers](https://www.jsmliving.com/node/129370)

$900-975/Unit

0 Beds

1 Bath

Available: Fall 2027
`;
    const [first, second] = parseJsm(page);
    expect(first).toMatchObject({ building: "601 S. Sixth - Campus Center", bedrooms: 3, bathrooms: 2, rentPerBedMin: 895, rentPerBedMax: 980, available: "Fall 2026" });
    expect(second).toMatchObject({ building: "105 E. Chalmers", bedrooms: 0, rentPerUnitMin: 900, rentPerUnitMax: 975 });
    expect(cleanFloorPlans([second])[0]).toMatchObject({ rentPerBedMin: 900, rentPerBedMax: 975 });
  });
});

describe("parseSeven07", () => {
  it("reads each card and doesn't borrow the next card's price", () => {
    const page = `[**Studio – Type 1** \\\\
\\\\
Studio \\| 1 bth \\| 539 sqft](https://liveseven07.com/floorplan/studio-type-1/)

[Starting at\\\\
\\\\
$1,990](https://liveseven07.com/floorplan/studio-type-1/)

[**2BR/2BA – Type 1** \\\\
\\\\
2 bd \\| 2 bth \\| 696 sqft](https://liveseven07.com/floorplan/2br/)

[Call for availability](https://liveseven07.com/floorplan/2br/)

[**4BR/2BA** \\\\
\\\\
4 bd \\| 2 bth \\| 1228 sqft](https://liveseven07.com/floorplan/4br/)

[Starting at\\\\
\\\\
$1,085](https://liveseven07.com/floorplan/4br/)
`;
    expect(parseSeven07(page)).toEqual([
      { name: "Studio – Type 1", bedrooms: 0, bathrooms: 1, squareFeetMin: 539, rentPerBedMin: 1990 },
      { name: "4BR/2BA", bedrooms: 4, bathrooms: 2, squareFeetMin: 1228, rentPerBedMin: 1085 },
    ]);
  });
});

describe("parseBurnham310", () => {
  const card = (name: string, layout: string, baths: string, squareFeet: string, price: string) => `![${name}](https://example.com/${name}.jpg)

${name}

_${layout}_
_/ ${baths} Bath_
_—_
_${squareFeet}_
_sq. ft_

See More Details

Private

${price}

N/A

### Specials

Look & Lease Within 48 Hours & Score A $50 Gift Card
`;
  const term = "Lease term: Annual (08/19/2027 - 07/31/2028)";

  it("reads each card's layout, size, monthly price, and move-in month", () => {
    const page = card("E1", "Studio", "1", "461", `Total Monthly Leasing Price $1,664.45+\n\n${term}`) + card("C1", "3 Bed", "3", "1,046", `Total Monthly Leasing Price $1,104.45\n\n${term}`);
    expect(parseBurnham310(page)).toEqual([
      { name: "E1", bedrooms: 0, bathrooms: 1, squareFeetMin: 461, rentPerBedMin: 1664.45, available: "August 2027" },
      { name: "C1", bedrooms: 3, bathrooms: 3, squareFeetMin: 1046, rentPerBedMin: 1104.45, available: "August 2027" },
    ]);
  });

  it("never takes the $50 gift card, or the next card's price, for a missing price", () => {
    const page = card("B1", "2 Bed", "1", "689", "Call for pricing") + card("B2", "2 Bed", "2", "809", `Total Monthly Leasing Price $1,099.45+\n\n${term}`);
    const plans = parseBurnham310(page);
    expect(plans.map(({ name, rentPerBedMin }) => [name, rentPerBedMin])).toEqual([["B1", undefined], ["B2", 1099.45]]);
  });
});

describe("parseOctave", () => {
  it("reads the price now, not a crossed-out one, and marks sold-out layouts as leased", () => {
    const page = `### A1

1 Bed / 1 Bath

547 SQ FT

**~~$1,899~~**

SOLD OUT!

![fp_C1](https://example.com/c1.jpg)

### C1

3 Bed / 3 Bath

1,111 SQ FT

**$1,219**

ONE SPACE REMAINING

[Lease Now](https://example.com/)

### D1

4 Bed / 4 Bath

1,423 SQ FT

**$1,079**

GROUP RATE AVAILABLE

### D4

4 Bed / 4 Bath

1,506 SQ FT

~~$1,109~~

**$999**

LIMITED AVAILABILITY

THE FEATURES

## Make your mark.
`;
    expect(parseOctave(page)).toEqual([
      { name: "A1", bedrooms: 1, bathrooms: 1, squareFeetMin: 547, rentPerBedMin: 1899, available: "Leased" },
      { name: "C1", bedrooms: 3, bathrooms: 3, squareFeetMin: 1111, rentPerBedMin: 1219, available: undefined },
      { name: "D1", bedrooms: 4, bathrooms: 4, squareFeetMin: 1423, rentPerBedMin: 1079, available: undefined },
      { name: "D4", bedrooms: 4, bathrooms: 4, squareFeetMin: 1506, rentPerBedMin: 999, available: undefined },
    ]);
  });
});

describe("parseIlliniTower", () => {
  const card = (name: string, layout: string, options: string) => `- ![${name} floor plan](https://example.com/plan.webp)

## [${name}](https://www.illinitoweruiuc.com/apartments/x)

${layout}

A short line about it.

${options}

[Learn More](https://www.illinitoweruiuc.com/apartments/x)

`;

  it("reads studios, private rooms, and shared rooms, each per person", () => {
    const page =
      card("S1", "- Studio\n- 1 Bath\n- 465 Sqft", "### Private\n\n~~~~**$2,715**") +
      card("B1 Private", "- 2 Beds\n- 1 Bath\n- 630 Sqft", "### Private Bedroom - 2-Bed\n\n~~~~**$2,630**") +
      card("B1 Shared", "- 2 Beds\n- 1 Bath\n- 630 Sqft", "### Shared\n\n~~~~**$1,315**\n\n### Private Bedroom - 2-Bed\n\n~~~~**Sold Out**");
    expect(parseIlliniTower(page)).toEqual([
      { name: "S1", bedrooms: 0, bathrooms: 1, squareFeetMin: 465, rentPerBedMin: 2715, available: undefined },
      { name: "B1 Private", bedrooms: 2, bathrooms: 1, squareFeetMin: 630, rentPerBedMin: 2630, available: undefined },
      { name: "B1 Shared", bedrooms: 2, bathrooms: 1, squareFeetMin: 630, rentPerBedMin: 1315, available: undefined },
    ]);
  });

  it("marks a layout as leased when every option is sold out, and skips headings that aren't layouts", () => {
    const page = card("C1", "- 3 Beds\n- 1 Bath\n- 760 Sqft", "### Private\n\n~~~~**Sold Out**") + "## Real Student experiences\n\n- $500 off\n";
    expect(parseIlliniTower(page)).toEqual([{ name: "C1", bedrooms: 3, bathrooms: 1, squareFeetMin: 760, rentPerBedMin: undefined, available: "Leased" }]);
  });
});

describe("a page that changed its layout", () => {
  it.each([parseBurnham310, parseOctave, parseIlliniTower])("gives no plans rather than wrong ones", (parse) => {
    expect(parse("# Floor plans\n\nNew look! Rent from $1,000. Call us at 217-555-0100.")).toEqual([]);
  });
});
