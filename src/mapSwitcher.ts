import type { Apartment } from "./apartment.ts";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import type { NeedsFit } from "./apartmentNeeds.ts";
import type { TravelPlanner } from "./classTravel.ts";
import type { CampusClass } from "./myClasses.ts";
import type { ApartmentMapView, MapSelection, SearchedPlace } from "./mapView.ts";
import type { NearbyPlace } from "./nearbyPlaces.ts";
import type { NeighborhoodRentFeature } from "./rentBenchmarks.ts";
import { OpenFreeMapApartmentMap } from "./openFreeMap.ts";

export type MapChoice = "flat" | "threeD";

const STORAGE_KEY = "uiuc-apartment-finder:map-choice";

/** The map picked in Settings, or the last one used; the flat map when there's neither. */
export function chooseInitialMap(savedChoice: string | null, startMap: "last" | MapChoice = "last"): MapChoice {
  if (startMap !== "last") {
    return startMap;
  }
  return savedChoice === "threeD" ? "threeD" : "flat";
}

interface MapElements {
  flatContainer: HTMLElement;
  threeDContainer: HTMLElement;
  flatButton: HTMLButtonElement;
  threeDButton: HTMLButtonElement;
  onSelect: (selection: MapSelection) => void;
  /** Which map to open in (Settings). */
  startMap: "last" | MapChoice;
  /** How much of the map the details panel covers, in pixels from its right edge. */
  coveredWidth: () => number;
  /** Routes to the person's classes by every way of travel, drawn by whichever map is showing. */
  travel: TravelPlanner;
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
  private selection: MapSelection | null = null;
  private nearbyPlaces: NearbyPlace[] = [];
  private neighborhoodRents: NeighborhoodRentFeature[] | null = null;
  private needsFits: Map<string, NeedsFit> | null = null;
  private walkMinutes: Map<string, number> | null = null;
  private classes: CampusClass[] = [];
  private savedIds = new Set<string>();
  private shortlistedIds = new Set<string>();
  private scrollFriendly = false;
  private classRoutesShown = true;
  private searchedPlace: SearchedPlace | null = null;

  constructor(private readonly elements: MapElements) {
    elements.flatButton.addEventListener("click", () => this.switchTo("flat"));
    elements.threeDButton.addEventListener("click", () => this.switchTo("threeD"));
    this.current = chooseInitialMap(readSavedChoice(), elements.startMap);
    this.switchTo(this.current);
  }

  showApartments(apartments: Apartment[]): void {
    this.apartments = apartments;
    this.maps[this.current]?.showApartments(apartments);
  }

  showBuildings(buildings: BuildingWithDetails[]): void {
    this.buildings = buildings;
    this.maps[this.current]?.showBuildings(buildings);
  }

  markNeeds(fits: Map<string, NeedsFit> | null): void {
    this.needsFits = fits;
    this.maps[this.current]?.markNeeds(fits);
  }

  showClasses(classes: CampusClass[]): void {
    this.classes = classes;
    this.maps[this.current]?.showClasses(classes);
  }

  markSaved(buildingIds: Set<string>): void {
    this.savedIds = buildingIds;
    this.maps[this.current]?.markSaved(buildingIds);
  }

  showSearchedPlace(place: SearchedPlace | null): void {
    this.searchedPlace = place;
    this.maps[this.current]?.showSearchedPlace(place);
  }

  setClassRoutesShown(shown: boolean): void {
    this.classRoutesShown = shown;
    this.maps[this.current]?.setClassRoutesShown(shown);
  }

  markShortlisted(buildingIds: Set<string>): void {
    this.shortlistedIds = buildingIds;
    this.maps[this.current]?.markShortlisted(buildingIds);
  }

  showAllClasses(): void {
    this.maps[this.current]?.showAllClasses();
  }

  setScrollFriendly(on: boolean): void {
    this.scrollFriendly = on;
    this.maps[this.current]?.setScrollFriendly(on);
  }

  /** Fits the map to its box after the layout around it changed, e.g. a screen switch. */
  resize(): void {
    this.maps[this.current]?.onShown();
  }

  focusClass(classId: string): void {
    this.maps[this.current]?.focusClass(classId);
  }

  markWalkColors(minutes: Map<string, number> | null): void {
    this.walkMinutes = minutes;
    this.maps[this.current]?.markWalkColors(minutes);
  }

  showNearbyPlaces(places: NearbyPlace[]): void {
    this.nearbyPlaces = places;
    this.maps[this.current]?.showNearbyPlaces(places);
  }

  /** Highlights what the details panel is showing, or nothing when it's closed. */
  setSelection(selection: MapSelection | null): void {
    this.selection = selection;
    this.maps[this.current]?.highlight(selection);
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
    map.showBuildings(this.buildings);
    map.markNeeds(this.needsFits);
    map.markWalkColors(this.walkMinutes);
    map.markSaved(this.savedIds);
    map.markShortlisted(this.shortlistedIds);
    map.setScrollFriendly(this.scrollFriendly);
    map.setClassRoutesShown(this.classRoutesShown);
    map.showClasses(this.classes);
    map.showApartments(this.apartments);
    map.highlight(this.selection);
    map.showNearbyPlaces(this.nearbyPlaces);
    map.showSearchedPlace(this.searchedPlace);
  }

  private createMap(choice: MapChoice): ApartmentMapView {
    const container = choice === "flat" ? this.elements.flatContainer : this.elements.threeDContainer;
    const map = new OpenFreeMapApartmentMap(container, {
      threeD: choice === "threeD",
      coveredWidth: this.elements.coveredWidth,
      travel: this.elements.travel,
      onSelect: (selection) => {
        this.selection = selection;
        this.elements.onSelect(selection);
      },
    });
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
