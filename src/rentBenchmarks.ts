/**
 * Census median rent by neighborhood, used to shade the map. These are averages for an area,
 * not listings for any building.
 */

/** One census tract's median rent from the American Community Survey, with its outline. */
export interface NeighborhoodRentFeature {
  type: "Feature";
  geometry: unknown;
  properties: { tract: string; medianRent: number | null; marginOfError: number | null };
}

/**
 * Color steps for the neighborhood rent shading: one violet hue, light (cheaper) to dark (pricier).
 * Checked with the dataviz palette validator: monotone lightness, visible steps, light end >= 2:1.
 */
export const RENT_SHADES = [
  { upTo: 800, color: "#a59ae9", label: "Under $800" },
  { upTo: 1000, color: "#8879dc", label: "$800–$999" },
  { upTo: 1200, color: "#6c5ccb", label: "$1,000–$1,199" },
  { upTo: 1400, color: "#5444b5", label: "$1,200–$1,399" },
  { upTo: Infinity, color: "#3c2d94", label: "$1,400 or more" },
];
export const NO_DATA_SHADE = { color: "#d6d4ce", label: "No estimate" };
