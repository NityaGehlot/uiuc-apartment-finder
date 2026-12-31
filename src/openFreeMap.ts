import * as maplibregl from "maplibre-gl";
// "?url" makes Vite copy MapLibre's background worker into the build and give us its address.
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Apartment } from "./apartment.ts";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import type { NeedsFit } from "./apartmentNeeds.ts";
import { buildClassMarker, buildRouteLabel, classSpots, placeRoute, travelLines } from "./classMarkers.ts";
import type { TravelMode, TravelPlanner } from "./classTravel.ts";
import type { LatLng } from "./distance.ts";
import type { CampusClass } from "./myClasses.ts";
import { formatDollars } from "./format.ts";
import { CHAMPAIGN_URBANA_BOUNDS, MAIN_QUAD } from "./distance.ts";
import {
  type ApartmentMapView,
  type MapSelection,
  type SearchedPlace,
  buildApartmentPin,
  buildBuildingPin,
  markPinFit,
  buildSearchedPlaceMarker,
  markPinSaved,
  markPinShortlisted,
  markPinWalk,
  buildMainQuadLabel,
  buildNearbyPin,
} from "./mapView.ts";
import type { NearbyPlace } from "./nearbyPlaces.ts";
import { NO_DATA_SHADE, type NeighborhoodRentFeature, RENT_SHADES } from "./rentBenchmarks.ts";
import { prefersLessMotion } from "./motion.ts";

maplibregl.setWorkerUrl(mapWorkerUrl);

/** The map source for routes to the person's classes. */
const TRAVEL_LINES_SOURCE = "travel-lines";
/** The walk to a nearby place, in the nearby places' Illini orange (also in style.css). */
const PLACE_COLOR = "#e84a27";
const PLACE_ROUTE_SOURCE = "place-route";

/** OpenFreeMap's "Liberty" style: free, no API key, drawn as vector graphics so zooming stays sharp. */
const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

/**
 * Style layers we hide to keep the map clear: railways, boundary lines, airport markings,
 * footpaths, one-way arrows, highway number badges, and the dense business and transit icons.
 */
const CLUTTER_LAYER_PATTERN = /rail|boundary|aeroway|airport|path|one_way|shield|poi_r7|poi_r20|poi_transit/;

/** Building names downloaded from OpenStreetMap by scripts/fetchCampusBuildings.ts. */
const BUILDINGS_URL = `${import.meta.env.BASE_URL}data/campus-buildings.json`;
const BUILDING_LABEL_LAYER = "campus-building-names";
/** Buildings known only by their address appear from this zoom in, so the zoomed-out map stays readable. */
const ADDRESS_BUILDINGS_MIN_ZOOM = 15;
/** Pins show their prices from this zoom in; farther out, 500 prices would cover each other. */
const PRICE_PILLS_MIN_ZOOM = 15.5;
const RENT_SOURCE = "neighborhood-rents";
const RENT_FILL_LAYER = "neighborhood-rent-fill";
const RENT_OUTLINE_LAYER = "neighborhood-rent-outline";

/** The GeoJSON shape MapLibre's sources accept. */
type GeoJsonData = Parameters<maplibregl.GeoJSONSource["setData"]>[0];

interface CampusBuildingsFile {
  buildings: { name: string; latitude: number; longitude: number; labelPriority: number }[];
}

export interface OpenFreeMapOptions {
  /** True tilts the map so buildings stand up; false is a flat, Google-style map. */
  threeD: boolean;
  onSelect: (selection: MapSelection) => void;
  /** How much of the map the details panel covers, in pixels from its right edge. */
  coveredWidth: () => number;
  /** Routes to the person's classes by every way of travel; the map draws the chosen mode's. */
  travel: TravelPlanner;
}

/** A free map (MapLibre + OpenFreeMap) of Champaign-Urbana, flat or 3D, with apartment pins and building names. */
export class OpenFreeMapApartmentMap implements ApartmentMapView {
  private readonly map: maplibregl.Map;
  private apartmentsById = new Map<string, Apartment>();
  private pins: maplibregl.Marker[] = [];
  private buildingPins: maplibregl.Marker[] = [];
  private nearbyPins: maplibregl.Marker[] = [];
  private buildingsById = new Map<string, BuildingWithDetails>();
  private needsFits: Map<string, NeedsFit> | null = null;
  private walkMinutes: Map<string, number> | null = null;
  private savedIds = new Set<string>();
  private shortlistedIds = new Set<string>();
  private classRoutesShown = true;
  private searchedMarker: maplibregl.Marker | null = null;
  private classes: CampusClass[] = [];
  private classMarkers: maplibregl.Marker[] = [];
  /** The open apartment, which routes to the person's classes start from. */
  private travelFrom: LatLng | null = null;
  /** The nearby place someone opened from that apartment, which gets its own walking route. */
  private placeTo: LatLng | null = null;
  /** Time-and-distance tags for the routes, kept above every pin. */
  private routeLabels: maplibregl.Marker[] = [];
  private readonly pinElements = new Map<string, HTMLElement>();
  private highlightedKey: string | null = null;
  private readonly styleLoaded: Promise<void>;
  private readonly rentHoverLabel = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });

  constructor(
    container: HTMLElement,
    private readonly options: OpenFreeMapOptions,
  ) {
    const { south, west, north, east } = CHAMPAIGN_URBANA_BOUNDS;
    this.map = new maplibregl.Map({
      attributionControl: false,
      container,
      center: [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
      zoom: options.threeD ? 14.6 : 14.3,
      pitch: options.threeD ? 45 : 0,
      maxPitch: options.threeD ? 60 : 0,
      minZoom: 11.5,
      maxBounds: [
        [west, south],
        [east, north],
      ],
      dragRotate: false,
    });
    this.map.setStyle(MAP_STYLE_URL, { transformStyle: (_previous, style) => cleanUpStyle(style, options.threeD) });
    this.map.touchZoomRotate.disableRotation();
    // Bottom right, like Google Maps, leaving the top left for the search box.
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    // Bottom left, because the details panel covers the right side and the credit must stay visible.
    this.map.addControl(
      new maplibregl.AttributionControl({
        customAttribution:
          'Walking routes <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a>',
      }),
      "bottom-left",
    );
    new maplibregl.Marker({ element: buildMainQuadLabel(), anchor: "center" })
      .setLngLat([MAIN_QUAD.longitude, MAIN_QUAD.latitude])
      .addTo(this.map);

    this.styleLoaded = new Promise((resolve) => this.map.once("load", () => resolve()));
    options.travel.onChange(() => void this.drawTravelLines());
    this.map.on("load", () => void this.addBuildingNames());
    const updateAddressBuildings = () => {
      container.classList.toggle("show-address-buildings", this.map.getZoom() >= ADDRESS_BUILDINGS_MIN_ZOOM);
      container.classList.toggle("show-prices", this.map.getZoom() >= PRICE_PILLS_MIN_ZOOM);
    };
    this.map.on("zoom", updateAddressBuildings);
    updateAddressBuildings();
    this.map.on("error", () => {
      // A single missing tile also triggers "error"; only a style that never loaded breaks the whole map.
      if (!this.map.isStyleLoaded()) {
        showMapError(container);
      }
    });
  }

  showApartments(apartments: Apartment[]): void {
    this.apartmentsById = new Map(apartments.map((apartment) => [apartment.id, apartment]));
    for (const pin of this.pins) {
      pin.remove();
    }
    // Pins are page elements rather than map graphics so 3D buildings and labels can never hide them.
    this.pins = apartments.map((apartment) => {
      const element = buildApartmentPin(apartment);
      this.pinElements.set(apartmentKey(apartment), element);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        this.select({ kind: "apartment", apartment });
        this.keepClearOfPanel(apartment);
      });
      return new maplibregl.Marker({ element }).setLngLat([apartment.longitude, apartment.latitude]).addTo(this.map);
    });
    this.pinElements.get(this.highlightedKey ?? "")?.classList.add("apartment-pin--selected");
  }

  showBuildings(buildings: BuildingWithDetails[]): void {
    this.buildingsById = new Map(buildings.map((building) => [building.id, building]));
    for (const pin of this.buildingPins) {
      pin.remove();
    }
    this.buildingPins = buildings.map((building) => {
      const element = buildBuildingPin(building);
      this.pinElements.set(buildingKey(building), element);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        this.select({ kind: "building", building });
        this.keepClearOfPanel(building);
      });
      return new maplibregl.Marker({ element }).setLngLat([building.longitude, building.latitude]).addTo(this.map);
    });
    this.pinElements.get(this.highlightedKey ?? "")?.classList.add("apartment-pin--selected");
    this.markNeeds(this.needsFits);
    this.markWalkColors(this.walkMinutes);
    this.markSaved(this.savedIds);
    this.markShortlisted(this.shortlistedIds);
  }

  markShortlisted(buildingIds: Set<string>): void {
    this.shortlistedIds = buildingIds;
    for (const building of this.buildingsById.values()) {
      const pin = this.pinElements.get(buildingKey(building));
      if (pin) {
        markPinShortlisted(pin, buildingIds.has(building.id));
      }
    }
  }

  markSaved(buildingIds: Set<string>): void {
    this.savedIds = buildingIds;
    for (const building of this.buildingsById.values()) {
      const pin = this.pinElements.get(buildingKey(building));
      if (pin) {
        markPinSaved(pin, buildingIds.has(building.id));
      }
    }
  }

  showSearchedPlace(place: SearchedPlace | null): void {
    this.searchedMarker?.remove();
    this.searchedMarker = null;
    if (place) {
      this.searchedMarker = new maplibregl.Marker({ element: buildSearchedPlaceMarker(place), anchor: "bottom" })
        .setLngLat([place.longitude, place.latitude])
        .addTo(this.map);
      this.flyTo(place);
    }
  }

  setClassRoutesShown(shown: boolean): void {
    this.classRoutesShown = shown;
    void this.drawTravelLines();
  }

  showAllClasses(): void {
    if (this.classMarkers.length === 0) {
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const marker of this.classMarkers) {
      bounds.extend(marker.getLngLat());
    }
    this.map.fitBounds(bounds, { padding: 80, maxZoom: 16, duration: prefersLessMotion() ? 0 : 800 });
  }

  markWalkColors(minutes: Map<string, number> | null): void {
    this.walkMinutes = minutes;
    for (const building of this.buildingsById.values()) {
      const pin = this.pinElements.get(buildingKey(building));
      if (pin) {
        markPinWalk(pin, minutes?.get(building.id));
      }
    }
  }

  markNeeds(fits: Map<string, NeedsFit> | null): void {
    this.needsFits = fits;
    for (const building of this.buildingsById.values()) {
      const pin = this.pinElements.get(buildingKey(building));
      if (pin) {
        markPinFit(pin, fits?.get(building.id));
      }
    }
  }

  showNearbyPlaces(places: NearbyPlace[]): void {
    for (const pin of this.nearbyPins) {
      pin.remove();
    }
    this.nearbyPins = places.map((place) => {
      const element = buildNearbyPin(place);
      this.pinElements.set(placeKey(place), element);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        this.select({ kind: "place", place });
        this.keepClearOfPanel(place);
      });
      return new maplibregl.Marker({ element }).setLngLat([place.longitude, place.latitude]).addTo(this.map);
    });
    this.pinElements.get(this.highlightedKey ?? "")?.classList.add("apartment-pin--selected");
  }

  showNeighborhoodRents(features: NeighborhoodRentFeature[] | null): void {
    void this.styleLoaded.then(() => {
      if (!features) {
        this.removeNeighborhoodRents();
        return;
      }
      const data = { type: "FeatureCollection", features } as GeoJsonData;
      const source = this.map.getSource<maplibregl.GeoJSONSource>(RENT_SOURCE);
      if (source) {
        source.setData(data);
      } else {
        this.addNeighborhoodRentLayers(data);
      }
    });
  }

  private addNeighborhoodRentLayers(data: GeoJsonData): void {
    this.map.addSource(RENT_SOURCE, { type: "geojson", data });
    // Below the first label layer, so street and building names stay readable on top of the shading.
    const firstLabelLayer = this.map.getStyle().layers.find((layer) => layer.type === "symbol")?.id;
    const shade: maplibregl.ExpressionSpecification = [
      "case",
      ["==", ["get", "medianRent"], null],
      NO_DATA_SHADE.color,
      ["step", ["get", "medianRent"], RENT_SHADES[0].color, ...RENT_SHADES.slice(0, -1).flatMap((step, index) => [step.upTo, RENT_SHADES[index + 1].color])],
    ];
    this.map.addLayer(
      { id: RENT_FILL_LAYER, type: "fill", source: RENT_SOURCE, paint: { "fill-color": shade, "fill-opacity": 0.55 } },
      firstLabelLayer,
    );
    this.map.addLayer(
      { id: RENT_OUTLINE_LAYER, type: "line", source: RENT_SOURCE, paint: { "line-color": "#ffffff", "line-width": 1.5 } },
      firstLabelLayer,
    );
    this.map.on("mousemove", RENT_FILL_LAYER, (event) => {
      const properties = event.features?.[0]?.properties as { tract: string; medianRent: number | null; marginOfError: number | null } | undefined;
      if (properties) {
        this.rentHoverLabel.setLngLat(event.lngLat).setText(describeNeighborhoodRent(properties)).addTo(this.map);
      }
    });
    this.map.on("mouseleave", RENT_FILL_LAYER, () => this.rentHoverLabel.remove());
  }

  private removeNeighborhoodRents(): void {
    this.rentHoverLabel.remove();
    for (const layer of [RENT_OUTLINE_LAYER, RENT_FILL_LAYER]) {
      if (this.map.getLayer(layer)) {
        this.map.removeLayer(layer);
      }
    }
    if (this.map.getSource(RENT_SOURCE)) {
      this.map.removeSource(RENT_SOURCE);
    }
  }

  focusApartment(apartmentId: string): void {
    const apartment = this.apartmentsById.get(apartmentId);
    if (apartment) {
      this.select({ kind: "apartment", apartment });
      this.flyTo(apartment);
    }
  }

  focusBuilding(buildingId: string): void {
    const building = this.buildingsById.get(buildingId);
    if (building) {
      this.select({ kind: "building", building });
      this.flyTo(building);
    }
  }

  highlight(selection: MapSelection | null): void {
    this.pinElements.get(this.highlightedKey ?? "")?.classList.remove("apartment-pin--selected");
    this.highlightedKey = selection && selectionKey(selection);
    this.pinElements.get(this.highlightedKey ?? "")?.classList.add("apartment-pin--selected");
    const place = selection?.kind === "building" ? selection.building : selection?.kind === "apartment" ? selection.apartment : null;
    // Opening a nearby place keeps the routes from the apartment it was opened from, and adds the walk to the place.
    if (selection?.kind === "place") {
      this.placeTo = selection.place;
      if (this.travelFrom) {
        void this.options.travel.planPlace(this.travelFrom, selection.place);
      }
    } else {
      this.travelFrom = place;
      this.placeTo = null;
    }
    void this.drawTravelLines();
  }

  showClasses(classes: CampusClass[]): void {
    this.classes = classes;
    for (const marker of this.classMarkers) {
      marker.remove();
    }
    this.classMarkers = classSpots(classes).map((spot) => {
      const element = buildClassMarker(spot);
      element.dataset.classIds = spot.classes.map((campusClass) => campusClass.id).join(" ");
      return new maplibregl.Marker({ element, anchor: "bottom" }).setLngLat([spot.longitude, spot.latitude]).addTo(this.map);
    });
    void this.drawTravelLines();
  }

  focusClass(classId: string): void {
    const marker = this.classMarkers.find((candidate) => candidate.getElement().dataset.classIds?.split(" ").includes(classId));
    if (!marker) {
      return;
    }
    const { lng, lat } = marker.getLngLat();
    this.flyTo({ latitude: lat, longitude: lng });
    const element = marker.getElement();
    element.classList.remove("class-marker--found");
    void element.offsetWidth; // Restarts the pulse when the same class is found twice in a row.
    element.classList.add("class-marker--found");
  }

  /**
   * The chosen way of travel's routes from the open apartment to each class building, labeled with time
   * and distance like Google Maps: walking dotted, biking dashed, driving solid.
   */
  private async drawTravelLines(): Promise<void> {
    await this.styleLoaded;
    const from = this.travelFrom;
    // With "Your classes" switched off in the key, no routes to them either; the walk to a nearby place stays.
    const routedClasses = from && this.classRoutesShown ? this.classes : [];
    const data = travelLines(from ?? { latitude: 0, longitude: 0 }, routedClasses, this.options.travel, this.options.travel.mode());
    const toPlace = from && this.placeTo ? placeRoute(from, this.placeTo, this.options.travel) : null;
    this.showRouteLabels([
      ...data.features.flatMap((feature) =>
        feature.geometry.type === "Point"
          ? [{ at: feature.geometry.coordinates, text: (feature.properties as { label: string }).label, kind: "class" as const, color: feature.properties.color }]
          : [],
      ),
      ...(toPlace ? [{ at: toPlace.at, text: toPlace.label, kind: "place" as const }] : []),
    ]);
    const placeData = {
      type: "FeatureCollection" as const,
      features: toPlace ? [{ type: "Feature" as const, geometry: { type: "LineString" as const, coordinates: toPlace.path }, properties: {} }] : [],
    };
    const source = this.map.getSource(TRAVEL_LINES_SOURCE) as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      (this.map.getSource(PLACE_ROUTE_SOURCE) as maplibregl.GeoJSONSource).setData(placeData);
      return;
    }
    this.map.addSource(TRAVEL_LINES_SOURCE, { type: "geojson", data });
    // Dash patterns can't vary by feature in MapLibre, so each way of travel gets its own layer.
    const lineStyles: [TravelMode, number[] | null][] = [
      ["walk", [0.1, 2]],
      ["bike", [2, 1.5]],
      ["drive", null],
      ["bus", null],
    ];
    for (const [mode, dashes] of lineStyles) {
      this.map.addLayer({
        id: `${TRAVEL_LINES_SOURCE}-${mode}`,
        type: "line",
        source: TRAVEL_LINES_SOURCE,
        filter: ["==", ["get", "mode"], mode],
        layout: { "line-cap": "round", "line-join": "round" },
        // Each class building's route in its own color (src/classMarkers.ts), so overlapping routes stay apart.
        paint: { "line-color": ["get", "color"], "line-width": mode === "walk" ? 3 : 4, ...(dashes ? { "line-dasharray": dashes } : {}) },
      });
    }
    // The walk to a nearby place: dotted like a walk, in the nearby places' orange.
    this.map.addSource(PLACE_ROUTE_SOURCE, { type: "geojson", data: placeData });
    this.map.addLayer({
      id: PLACE_ROUTE_SOURCE,
      type: "line",
      source: PLACE_ROUTE_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": PLACE_COLOR, "line-width": 3, "line-dasharray": [0.1, 2] },
    });
  }

  /** Replaces the routes' time-and-distance tags; as page elements they sit above every pin, unlike map text. */
  private showRouteLabels(labels: { at: [number, number]; text: string; kind: "class" | "place"; color?: string }[]): void {
    for (const label of this.routeLabels) {
      label.remove();
    }
    this.routeLabels = labels.map(({ at, text, kind, color }) =>
      new maplibregl.Marker({ element: buildRouteLabel(text, kind, color), anchor: "center" }).setLngLat(at).addTo(this.map),
    );
  }

  setScrollFriendly(on: boolean): void {
    if (on) {
      this.map.cooperativeGestures.enable();
    } else {
      this.map.cooperativeGestures.disable();
    }
  }

  onShown(): void {
    this.map.resize();
  }

  /**
   * Adds grey building names, like Google Maps, from our downloaded list. The map's own data
   * only names some buildings (dorms, libraries), so most campus halls would otherwise be unlabeled.
   */
  private async addBuildingNames(): Promise<void> {
    try {
      const response = await fetch(BUILDINGS_URL);
      if (!response.ok) {
        return; // Labels are a nice extra; the map works without them.
      }
      const { buildings } = (await response.json()) as CampusBuildingsFile;
      this.map.addSource(BUILDING_LABEL_LAYER, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: buildings.map((building) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [building.longitude, building.latitude] },
            properties: { name: building.name, priority: building.labelPriority },
          })),
        },
      });
      this.map.addLayer({
        id: BUILDING_LABEL_LAYER,
        type: "symbol",
        source: BUILDING_LABEL_LAYER,
        minzoom: 15,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 15, 10.5, 18, 13],
          "text-max-width": 8,
          // When labels would overlap, campus buildings win over houses and shops.
          "symbol-sort-key": ["get", "priority"],
          "text-padding": 4,
        },
        paint: {
          "text-color": "#5f6368",
          "text-halo-color": "rgba(255, 255, 255, 0.9)",
          "text-halo-width": 1.5,
        },
      });
    } catch {
      // Same as above: no labels is better than a broken map.
    }
  }

  private select(selection: MapSelection): void {
    this.highlight(selection);
    this.options.onSelect(selection);
  }

  /** Zooms in far enough that buildings known only by address are shown too, centered in the uncovered part of the map. */
  private flyTo(place: { latitude: number; longitude: number }): void {
    this.map.flyTo({
      center: [place.longitude, place.latitude],
      zoom: Math.max(this.map.getZoom(), 16),
      offset: [-this.options.coveredWidth() / 2, 0],
      duration: prefersLessMotion() ? 0 : 800,
    });
  }

  /** Slides the map when the chosen pin is hidden behind the details panel. */
  private keepClearOfPanel(place: { latitude: number; longitude: number }): void {
    const margin = 40;
    const clearEdge = this.map.getContainer().clientWidth - this.options.coveredWidth() - margin;
    const pinX = this.map.project([place.longitude, place.latitude]).x;
    if (pinX > clearEdge) {
      this.map.panBy([pinX - clearEdge, 0], { duration: prefersLessMotion() ? 0 : 300 });
    }
  }
}

function selectionKey(selection: MapSelection): string {
  if (selection.kind === "building") {
    return buildingKey(selection.building);
  }
  return selection.kind === "apartment" ? apartmentKey(selection.apartment) : placeKey(selection.place);
}

function placeKey(place: NearbyPlace): string {
  return `place:${place.category}:${place.name}:${place.latitude}:${place.longitude}`;
}

function buildingKey(building: BuildingWithDetails): string {
  return `building:${building.id}`;
}

function apartmentKey(apartment: Apartment): string {
  return `apartment:${apartment.id}`;
}

/** "Census Tract 57.02: median rent $1,050 (±$120)". MapLibre turns null properties into the text "null". */
function describeNeighborhoodRent(properties: { tract: string; medianRent: number | null; marginOfError: number | null }): string {
  const rent = Number(properties.medianRent);
  if (properties.medianRent === null || String(properties.medianRent) === "null" || !Number.isFinite(rent)) {
    return `${properties.tract}: no Census rent estimate`;
  }
  const margin = Number(properties.marginOfError);
  const marginText = Number.isFinite(margin) && margin > 0 ? ` (±${formatDollars(margin)})` : "";
  return `${properties.tract}: median rent ${formatDollars(rent)}${marginText}`;
}

/**
 * Removes clutter layers before the map loads the style, so they're never drawn (or checked).
 * For the flat map, also swaps the raised 3D buildings for flat ones at every zoom.
 */
function cleanUpStyle(style: maplibregl.StyleSpecification, threeD: boolean): maplibregl.StyleSpecification {
  const layers = style.layers
    .filter((layer) => !CLUTTER_LAYER_PATTERN.test(layer.id))
    .filter((layer) => threeD || layer.id !== "building-3d")
    .map((layer) => (!threeD && layer.id === "building" ? { ...layer, maxzoom: 24 } : layer));
  return { ...style, layers };
}

/** Shown if the map style can't load (for example, no internet); the table below still works. */
function showMapError(container: HTMLElement): void {
  if (container.querySelector(".map-error")) {
    return;
  }
  const message = document.createElement("p");
  message.className = "map-error";
  message.textContent = "The map couldn't load. Check your internet connection and reload; the table below still works.";
  container.append(message);
}
