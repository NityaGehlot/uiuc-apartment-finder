import { type Apartment, MANUAL_SOURCE } from "./apartment.ts";
import { type BuildingWithDetails, formatRentRange } from "./apartmentBuilding.ts";
import { formatRentPerPerson } from "./format.ts";
import type { CampusClass } from "./myClasses.ts";
import type { NeighborhoodRentFeature } from "./rentBenchmarks.ts";

/** What the buttons in a building's popup do. */
export interface BuildingActions {
  onAddToComparison: (building: BuildingWithDetails) => void;
  isSaved: (buildingId: string) => boolean;
  /** Saves or un-saves; resolves to whether it's saved afterward (unchanged if the person isn't signed in). */
  onToggleSave: (building: BuildingWithDetails) => Promise<boolean>;
  /** The signed-in person's classes, for walking times in the popup (read when it opens). */
  myClasses: () => CampusClass[];
}

/** What every map in the app can do, so the rest of the app doesn't care which map is showing. */
export interface ApartmentMapView {
  /** The user's own apartments (orange pins). */
  showApartments(apartments: Apartment[]): void;
  /** Apartment buildings from OpenStreetMap (blue pins). */
  showBuildings(buildings: BuildingWithDetails[], actions: BuildingActions): void;
  /** Shades neighborhoods by Census median rent, or removes the shading when given null. */
  showNeighborhoodRents(features: NeighborhoodRentFeature[] | null): void;
  /** Moves to one apartment and opens its popup, e.g. when its table row is clicked. */
  focusApartment(apartmentId: string): void;
  /** Moves to one apartment building and opens its popup, e.g. from the saved list. */
  focusBuilding(buildingId: string): void;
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

/** A smaller blue pin for an apartment building. Hover shows its name and price, if known. */
export function buildBuildingPin(building: BuildingWithDetails): HTMLElement {
  const price = formatRentRange(building.details);
  const className = building.addressOnly ? "apartment-pin apartment-pin--building apartment-pin--address" : "apartment-pin apartment-pin--building";
  return buildPin(className, price ? `${building.name}: ${price}` : building.name);
}

function buildPin(className: string, label: string): HTMLElement {
  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = className;
  pin.title = label;
  pin.setAttribute("aria-label", label);
  return pin;
}
