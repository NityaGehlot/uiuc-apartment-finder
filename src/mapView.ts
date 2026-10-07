import { type Apartment, MANUAL_SOURCE } from "./apartment.ts";
import { formatRentPerPerson } from "./format.ts";

/** What every map in the app can do, so the rest of the app doesn't care which map is showing. */
export interface ApartmentMapView {
  showApartments(apartments: Apartment[]): void;
  /** Moves to one apartment and opens its popup, e.g. when its table row is clicked. */
  focusApartment(apartmentId: string): void;
  /** Called when the map becomes visible again, so it can resize to fit its box. */
  onShown(): void;
}

/** Keeps panning around Champaign-Urbana so the map can't drift off to nowhere. */
export const CHAMPAIGN_URBANA_BOUNDS = { south: 40.03, west: -88.4, north: 40.2, east: -88.08 };

/** The "Main Quad" label shown on both maps. */
export function buildMainQuadLabel(): HTMLElement {
  const label = document.createElement("div");
  label.className = "quad-marker";
  label.innerHTML = '<span class="quad-marker__dot"></span><span class="quad-marker__label">Main Quad</span>';
  return label;
}

/** A round pin for one apartment; blue for landlord listings, orange for ones the user added. Hover shows the rent. */
export function buildApartmentPin(apartment: Apartment): HTMLElement {
  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = apartment.source === MANUAL_SOURCE ? "apartment-pin apartment-pin--manual" : "apartment-pin";
  pin.title = `${apartment.title}: ${formatRentPerPerson(apartment)}`;
  pin.setAttribute("aria-label", pin.title);
  return pin;
}
