import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// "?url" makes Vite copy MapLibre's background worker into the build and give us its address.
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { type Apartment, MANUAL_SOURCE } from "./apartment.ts";
import { MAIN_QUAD } from "./distance.ts";
import { formatBedrooms, formatRentPerPerson } from "./format.ts";

/** OpenFreeMap's "Liberty" style: free, no API key, and drawn as vector graphics so zooming stays sharp and smooth. */
maplibregl.setWorkerUrl(mapWorkerUrl);

const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

/**
 * Style layers we hide to keep the map clear: railways, boundary lines, airport markings,
 * footpaths, one-way arrows, and the dense business and transit icons.
 */
const CLUTTER_LAYER_PATTERN = /rail|boundary|aeroway|airport|path|one_way|poi_r7|poi_r20|poi_transit/;

const LISTING_COLOR = "#1d4ed8";
const MANUAL_COLOR = "#c2410c";
const PIN_SOURCE = "apartments";
const PIN_LAYER = "apartment-pins";

/** Keeps panning around Champaign-Urbana so the map can't drift off to nowhere. */
const CHAMPAIGN_URBANA_BOUNDS: [[number, number], [number, number]] = [
  [-88.4, 40.03],
  [-88.08, 40.2],
];

/** A map of Champaign-Urbana with one pin per apartment. */
export class ApartmentMap {
  private readonly map: maplibregl.Map;
  private readonly ready: Promise<void>;
  private apartmentsById = new Map<string, Apartment>();
  private readonly hoverLabel = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
  private openPopup: maplibregl.Popup | null = null;

  constructor(container: HTMLElement) {
    this.map = new maplibregl.Map({
      container,
      style: MAP_STYLE_URL,
      center: [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
      zoom: 13.6,
      minZoom: 11.5,
      maxBounds: CHAMPAIGN_URBANA_BOUNDS,
      dragRotate: false,
      pitchWithRotate: false,
      cooperativeGestures: false,
    });
    this.map.touchZoomRotate.disableRotation();
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");

    this.ready = new Promise((resolve) => {
      this.map.on("load", () => {
        this.hideClutter();
        this.addPinLayer();
        this.addMainQuadLabel();
        resolve();
      });
    });
    this.map.on("error", () => {
      // A single missing tile also triggers "error"; only a style that never loaded breaks the whole map.
      if (!this.map.isStyleLoaded()) {
        showMapError(container);
      }
    });
  }

  async showApartments(apartments: Apartment[]): Promise<void> {
    await this.ready;
    this.apartmentsById = new Map(apartments.map((apartment) => [apartment.id, apartment]));
    this.map.getSource<GeoJSONSource>(PIN_SOURCE)?.setData({
      type: "FeatureCollection",
      features: apartments.map((apartment) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [apartment.longitude, apartment.latitude] },
        properties: { id: apartment.id, color: apartment.source === MANUAL_SOURCE ? MANUAL_COLOR : LISTING_COLOR },
      })),
    });
  }

  /** Glides to one apartment and opens its popup, e.g. when its table row is clicked. */
  focusApartment(apartmentId: string): void {
    const apartment = this.apartmentsById.get(apartmentId);
    if (!apartment) {
      return;
    }
    this.openPopup?.remove();
    // Offset the pin below center so its popup, which opens above it, fits on screen.
    this.map.flyTo({
      center: [apartment.longitude, apartment.latitude],
      zoom: Math.max(this.map.getZoom(), 16),
      offset: [0, 120],
      duration: 800,
    });
    this.map.once("moveend", () => this.showPopup(apartment));
  }

  private hideClutter(): void {
    for (const layer of this.map.getStyle().layers) {
      if (CLUTTER_LAYER_PATTERN.test(layer.id)) {
        this.map.setLayoutProperty(layer.id, "visibility", "none");
      }
    }
  }

  private addPinLayer(): void {
    this.map.addSource(PIN_SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    this.map.addLayer({
      id: PIN_LAYER,
      type: "circle",
      source: PIN_SOURCE,
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 5, 16, 9],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2.5,
      },
    });

    this.map.on("mouseenter", PIN_LAYER, (event) => {
      this.map.getCanvas().style.cursor = "pointer";
      const apartment = this.apartmentAt(event);
      if (apartment) {
        this.hoverLabel.setLngLat([apartment.longitude, apartment.latitude]).setText(formatRentPerPerson(apartment)).addTo(this.map);
      }
    });
    this.map.on("mouseleave", PIN_LAYER, () => {
      this.map.getCanvas().style.cursor = "";
      this.hoverLabel.remove();
    });
    this.map.on("click", PIN_LAYER, (event) => {
      const apartment = this.apartmentAt(event);
      if (apartment) {
        this.hoverLabel.remove();
        this.showPopup(apartment);
      }
    });
  }

  private apartmentAt(event: MapLayerMouseEvent): Apartment | undefined {
    const id = event.features?.[0]?.properties?.id as string | undefined;
    return id ? this.apartmentsById.get(id) : undefined;
  }

  private showPopup(apartment: Apartment): void {
    this.openPopup?.remove();
    this.openPopup = new maplibregl.Popup({ offset: 12, maxWidth: "260px" })
      .setLngLat([apartment.longitude, apartment.latitude])
      .setDOMContent(buildPopup(apartment))
      .addTo(this.map);
  }

  private addMainQuadLabel(): void {
    const label = document.createElement("div");
    label.className = "quad-marker";
    label.innerHTML = '<span class="quad-marker__dot"></span><span class="quad-marker__label">Main Quad</span>';
    new maplibregl.Marker({ element: label, anchor: "center" }).setLngLat([MAIN_QUAD.longitude, MAIN_QUAD.latitude]).addTo(this.map);
  }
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

function buildPopup(apartment: Apartment): HTMLElement {
  const popup = document.createElement("div");
  popup.className = "apartment-popup";

  if (apartment.photoUrl) {
    const photo = document.createElement("img");
    photo.src = apartment.photoUrl;
    photo.alt = "";
    photo.loading = "lazy";
    popup.append(photo);
  }

  const title = document.createElement("strong");
  title.textContent = apartment.title;
  const rent = document.createElement("div");
  rent.className = "apartment-popup__rent";
  rent.textContent = formatRentPerPerson(apartment);
  const details = document.createElement("div");
  const bedrooms = formatBedrooms(apartment.bedrooms);
  details.textContent = `${bedrooms === "Studio" ? "Studio" : `${bedrooms} bed`} · ${apartment.address}`;
  popup.append(title, rent, details);

  if (apartment.listingUrl) {
    const link = document.createElement("a");
    link.href = apartment.listingUrl;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "View listing →";
    popup.append(link);
  }
  return popup;
}
