import { type Apartment, MANUAL_SOURCE } from "./apartment.ts";
import { type BuildingWithDetails, formatRentRange } from "./apartmentBuilding.ts";
import type { NeedsFit } from "./apartmentNeeds.ts";
import { formatRentPerPerson } from "./format.ts";
import { isFullyLeased } from "./listings.ts";
import { categoryLabel, type NearbyPlace } from "./nearbyPlaces.ts";
import type { NeighborhoodRentFeature } from "./rentBenchmarks.ts";

/** The pin someone chose on the map. */
export type MapSelection =
  | { kind: "building"; building: BuildingWithDetails }
  | { kind: "apartment"; apartment: Apartment }
  | { kind: "place"; place: NearbyPlace };

/** What every map in the app can do, so the rest of the app doesn't care which map is showing. */
export interface ApartmentMapView {
  /** The user's own apartments (purple pins). */
  showApartments(apartments: Apartment[]): void;
  /** Apartment buildings from OpenStreetMap (blue pins). */
  showBuildings(buildings: BuildingWithDetails[]): void;
  /** Marks places around the open apartment with small dots, replacing any already marked. */
  showNearbyPlaces(places: NearbyPlace[]): void;
  /** Shades neighborhoods by Census median rent, or removes the shading when given null. */
  showNeighborhoodRents(features: NeighborhoodRentFeature[] | null): void;
  /** Moves to one apartment and selects it, e.g. when its table row is clicked. */
  focusApartment(apartmentId: string): void;
  /** Moves to one apartment building and selects it, e.g. from search or the saved list. */
  focusBuilding(buildingId: string): void;
  /** Fades buildings that don't fit the person's needs and colors those with no price, or clears that when given null. */
  markNeeds(fits: Map<string, NeedsFit> | null): void;
  /** Highlights the pin for what's selected, or none when given null. */
  highlight(selection: MapSelection | null): void;
  /** Called when the map becomes visible again, so it can resize to fit its box. */
  onShown(): void;
}

/** The "Main Quad" label shown on both maps. */
export function buildMainQuadLabel(): HTMLElement {
  const label = document.createElement("div");
  label.className = "quad-marker";
  label.innerHTML = '<span class="quad-marker__dot"></span><span class="quad-marker__label">Main Quad</span>';
  return label;
}

/** A round pin for one of the user's apartments. Hover shows the rent. */
export function buildApartmentPin(apartment: Apartment): HTMLElement {
  const className = apartment.source === MANUAL_SOURCE ? "apartment-pin apartment-pin--manual" : "apartment-pin";
  return buildPin(className, `${apartment.title}: ${formatRentPerPerson(apartment)}`);
}

/** A smaller blue pin for an apartment building, gray when it's fully leased. Hover shows its name and price, if known. */
export function buildBuildingPin(building: BuildingWithDetails): HTMLElement {
  const price = formatRentRange(building.details);
  const leased = isFullyLeased(building.listing);
  const className = [
    "apartment-pin apartment-pin--building",
    ...(building.addressOnly ? ["apartment-pin--address"] : []),
    ...(leased ? ["apartment-pin--leased"] : []),
  ].join(" ");
  const label = price ? `${building.name}: ${price}` : building.name;
  return buildPin(className, leased ? `${label} (fully leased)` : label);
}

/** Shows how a building's pin fits the person's needs: faded when it doesn't, its own color when its price is unknown. */
export function markPinFit(pin: HTMLElement, fit: NeedsFit | undefined): void {
  pin.classList.toggle("apartment-pin--needs-miss", fit === "miss");
  pin.classList.toggle("apartment-pin--no-price", fit === "noPrice");
}

/** A small dot for a nearby place. Hover shows what it is. */
export function buildNearbyPin(place: NearbyPlace): HTMLElement {
  return buildPin("apartment-pin apartment-pin--nearby", `${categoryLabel(place.category)}: ${place.name}`);
}

function buildPin(className: string, label: string): HTMLElement {
  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = className;
  pin.title = label;
  pin.setAttribute("aria-label", label);
  return pin;
}
