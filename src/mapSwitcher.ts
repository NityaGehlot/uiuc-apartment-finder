import type { Apartment } from "./apartment.ts";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import type { ApartmentMapView, BuildingActions } from "./mapView.ts";
import type { NeighborhoodRentFeature } from "./rentBenchmarks.ts";
import { OpenFreeMapApartmentMap } from "./openFreeMap.ts";

export type MapChoice = "flat" | "threeD";

const STORAGE_KEY = "uiuc-apartment-finder:map-choice";

/** The flat map is the default; the 3D map opens only if the user picked it last time. */
export function chooseInitialMap(savedChoice: string | null): MapChoice {
  return savedChoice === "threeD" ? "threeD" : "flat";
}

interface MapElements {
  flatContainer: HTMLElement;
  threeDContainer: HTMLElement;
  flatButton: HTMLButtonElement;
  threeDButton: HTMLButtonElement;
}

/**
 * Shows one map at a time and lets the user switch between them. Each map is only created
 * the first time it's shown, so the page doesn't start up a map nobody looks at.
 */
export class MapSwitcher {
  private readonly maps: Partial<Record<MapChoice, ApartmentMapView>> = {};
  private current: MapChoice;
  private apartments: Apartment[] = [];
  private buildings: BuildingWithDetails[] = [];
  private buildingActions: BuildingActions | null = null;
  private neighborhoodRents: NeighborhoodRentFeature[] | null = null;

  constructor(private readonly elements: MapElements) {
    elements.flatButton.addEventListener("click", () => this.switchTo("flat"));
    elements.threeDButton.addEventListener("click", () => this.switchTo("threeD"));
    this.current = chooseInitialMap(readSavedChoice());
    this.switchTo(this.current);
  }

  showApartments(apartments: Apartment[]): void {
    this.apartments = apartments;
    this.maps[this.current]?.showApartments(apartments);
  }

  showBuildings(buildings: BuildingWithDetails[], actions: BuildingActions): void {
    this.buildings = buildings;
    this.buildingActions = actions;
    this.maps[this.current]?.showBuildings(buildings, actions);
  }

  focusBuilding(buildingId: string): void {
    this.maps[this.current]?.focusBuilding(buildingId);
  }

  showNeighborhoodRents(features: NeighborhoodRentFeature[] | null): void {
    this.neighborhoodRents = features;
    this.maps[this.current]?.showNeighborhoodRents(features);
  }

  focusApartment(apartmentId: string): void {
    this.maps[this.current]?.focusApartment(apartmentId);
  }

  private switchTo(choice: MapChoice): void {
    this.current = choice;
    const showFlat = choice === "flat";
    this.elements.flatContainer.hidden = !showFlat;
    this.elements.threeDContainer.hidden = showFlat;
    this.elements.flatButton.setAttribute("aria-pressed", String(showFlat));
    this.elements.threeDButton.setAttribute("aria-pressed", String(!showFlat));
    saveChoice(choice);

    const map = this.maps[choice] ?? this.createMap(choice);
    map.onShown();
    map.showNeighborhoodRents(this.neighborhoodRents);
    if (this.buildingActions) {
      map.showBuildings(this.buildings, this.buildingActions);
    }
    map.showApartments(this.apartments);
  }

  private createMap(choice: MapChoice): ApartmentMapView {
    const container = choice === "flat" ? this.elements.flatContainer : this.elements.threeDContainer;
    const map = new OpenFreeMapApartmentMap(container, { threeD: choice === "threeD" });
    this.maps[choice] = map;
    return map;
  }
}

function readSavedChoice(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveChoice(choice: MapChoice): void {
  try {
    localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Not remembering the choice is fine; the map still works.
  }
}
