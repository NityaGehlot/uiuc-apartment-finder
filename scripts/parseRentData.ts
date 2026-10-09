import type { NeighborhoodRentFeature } from "../src/rentBenchmarks.ts";

/** A census tract outline from the Census Bureau's TIGERweb map service. */
export interface TractFeature {
  type: "Feature";
  geometry: unknown;
  properties: { GEOID: string; NAME: string };
}

/**
 * Joins Census median rents (rows from the ACS API: a header row, then one row per tract) onto
 * tract outlines. The Census marks missing estimates with large negative codes, which become null.
 */
export function joinNeighborhoodRents(tracts: TractFeature[], acsRows: string[][]): NeighborhoodRentFeature[] {
  const [header, ...rows] = acsRows;
  const column = (name: string) => header.indexOf(name);
  const rentsByTract = new Map<string, { medianRent: number | null; marginOfError: number | null }>();
  for (const row of rows) {
    const geoid = row[column("state")] + row[column("county")] + row[column("tract")];
    rentsByTract.set(geoid, {
      medianRent: censusNumber(row[column("B25064_001E")]),
      marginOfError: censusNumber(row[column("B25064_001M")]),
    });
  }
  return tracts.map((tract) => ({
    type: "Feature",
    geometry: tract.geometry,
    properties: {
      tract: tract.properties.NAME,
      ...(rentsByTract.get(tract.properties.GEOID) ?? { medianRent: null, marginOfError: null }),
    },
  }));
}

function censusNumber(value: string | undefined): number | null {
  const number = Number(value);
  return value !== undefined && value !== null && Number.isFinite(number) && number >= 0 ? number : null;
}
