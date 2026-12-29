import { type Apartment, MANUAL_SOURCE } from "./apartment.ts";
import { type BuildingWithDetails, formatRentRange } from "./apartmentBuilding.ts";
import type { NeedsFit } from "./apartmentNeeds.ts";
import type { CampusClass } from "./myClasses.ts";
import { formatDollars, formatRentPerPerson } from "./format.ts";
import { isFullyLeased, rentPerBedRange } from "./listings.ts";
import { walkBand } from "./walkColors.ts";
import { categoryLabel, type NearbyPlace } from "./nearbyPlaces.ts";
import type { NeighborhoodRentFeature } from "./rentBenchmarks.ts";

/** A place found with the search box, marked on the map with its name. */
export interface SearchedPlace {
  name: string;
  latitude: number;
  longitude: number;
}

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
  /** Colors building pins by their average walk to the person's classes (minutes by building id), or clears that when given null. */
  markWalkColors(minutes: Map<string, number> | null): void;
  /** Marks the buildings the person saved (the My classes screen shows only those). */
  markSaved(buildingIds: Set<string>): void;
  /** Marks the buildings on the roommate group's shortlist (the Roommates screen shows only those). */
  markShortlisted(buildingIds: Set<string>): void;
  /** Marks a place found with the search box (a campus building) and moves to it, or clears the mark when given null. */
  showSearchedPlace(place: SearchedPlace | null): void;
  /** Zooms to show all of the person's classes, e.g. when the My classes screen opens. */
  showAllClasses(): void;
  /** Marks the buildings the person has classes in, and draws walking lines to them from the open apartment. */
  showClasses(classes: CampusClass[]): void;
  /** Shows or hides the classes' routes and time labels, when "Your classes" is switched off in the key. */
  setClassRoutesShown(shown: boolean): void;
  /** Moves to the building one of the person's classes meets in, e.g. from a class card's Map button in My classes. */
  focusClass(classId: string): void;
  /** Highlights the pin for what's selected, or none when given null. */
  highlight(selection: MapSelection | null): void;
  /** Called when the map becomes visible again, so it can resize to fit its box. */
  onShown(): void;
  /** On a phone with more page below, one finger over the map moves the page, and two move the map (src/mapScrolling.ts). */
  setScrollFriendly(on: boolean): void;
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
  const pin = buildPin(className, leased ? `${label} (fully leased)` : label);
  // The lowest rent per bed, shown as a price pill once the map is zoomed in (like Airbnb's and Redfin's maps).
  const lowest = rentPerBedRange(building.listing)?.min ?? building.details.rentPerPersonFrom ?? null;
  if (lowest !== null) {
    const pill = document.createElement("span");
    pill.className = "apartment-pin__price";
    pill.textContent = formatDollars(lowest);
    pin.classList.add("apartment-pin--priced");
    pin.append(pill);
  }
  return pin;
}

/** Shows how a building's pin fits the person's needs: faded when it doesn't, its own color when its price is unknown. */
export function markPinFit(pin: HTMLElement, fit: NeedsFit | undefined): void {
  pin.classList.toggle("apartment-pin--needs-miss", fit === "miss");
  pin.classList.toggle("apartment-pin--no-price", fit === "noPrice");
}

/** Marks a building's pin as on the roommate group's shortlist, so the Roommates map can show just those. */
export function markPinShortlisted(pin: HTMLElement, shortlisted: boolean): void {
  pin.classList.toggle("apartment-pin--shortlisted", shortlisted);
}

/** Marks a building's pin as one the person saved, so the My classes map can show just those. */
export function markPinSaved(pin: HTMLElement, saved: boolean): void {
  pin.classList.toggle("apartment-pin--saved", saved);
}

/** Colors a building's pin by its average walk to the person's classes and says the walk on hover; undefined clears it. */
export function markPinWalk(pin: HTMLElement, minutes: number | undefined): void {
  const baseLabel = pin.dataset.baseLabel ?? pin.title;
  pin.dataset.baseLabel = baseLabel;
  let label = baseLabel;
  if (minutes === undefined) {
    delete pin.dataset.walk;
  } else {
    pin.dataset.walk = walkBand(minutes);
    label = `${baseLabel} · ${minutes} min avg walk to your classes`;
  }
  pin.title = label;
  pin.setAttribute("aria-label", label);
}

/** A labeled pin for a place found with the search box, like Google Maps' red pin. */
export function buildSearchedPlaceMarker(place: SearchedPlace): HTMLElement {
  const marker = document.createElement("div");
  marker.className = "searched-place";
  const dot = document.createElement("span");
  dot.className = "searched-place__dot";
  const label = document.createElement("span");
  label.className = "searched-place__label";
  label.textContent = place.name;
  marker.append(dot, label);
  return marker;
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
