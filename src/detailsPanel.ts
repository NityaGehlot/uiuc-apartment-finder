import { buildApartmentDetails } from "./apartmentDetails.ts";
import { type BuildingActions, buildBuildingDetails } from "./buildingDetails.ts";
import type { MapSelection } from "./mapView.ts";
import { buildRentBar, lowestRent } from "./rentBar.ts";
import { buildPlaceDetails, type PlaceOrigin } from "./placeDetails.ts";
import { scrollBehavior } from "./motion.ts";

/** Below this width the panel sits under the map; must match the breakpoint in style.css. */
const STACKED_LAYOUT = "(max-width: 800px)";

/** True on phones, where the panel is below the map instead of inside it. */
export function isStackedLayout(): boolean {
  return window.matchMedia(STACKED_LAYOUT).matches;
}

export interface DetailsPanel {
  show(selection: MapSelection): void;
  /** Rebuilds what's showing, e.g. after a save or a new class changes it. */
  refresh(): void;
  /** Redraws only the bar under the price, so choosing a price range can't clear a review being typed. */
  refreshRentBar(): void;
  /** How much of the map the panel covers right now, in pixels from its right edge. */
  coveredWidth(): number;
  /** Puts an open apartment away on screens it isn't part of, and brings it back as it was. */
  setAside(aside: boolean): void;
}

/** The panel inside the map's frame: hidden until a pin is chosen, then that apartment's details. */
export function setUpDetailsPanel(actions: BuildingActions, onSelectionChange: (selection: MapSelection | null) => void): DetailsPanel {
  const panel = document.querySelector<HTMLElement>("#details-panel")!;
  const closeButton = document.querySelector<HTMLButtonElement>("#details-close")!;
  const content = document.querySelector<HTMLElement>("#details-content")!;
  let selection: MapSelection | null = null;
  /** The apartment whose nearby places are showing, so a place can link back to it. */
  let apartment: Exclude<MapSelection, { kind: "place" }> | null = null;

  closeButton.addEventListener("click", () => {
    selection = null;
    apartment = null;
    render();
    onSelectionChange(null);
  });

  function origin(from: Exclude<MapSelection, { kind: "place" }>): PlaceOrigin {
    if (from.kind === "building") {
      return from.building;
    }
    return { name: from.apartment.title, latitude: from.apartment.latitude, longitude: from.apartment.longitude };
  }

  function backToApartment(): void {
    selection = apartment;
    render();
    panel.scrollTop = 0;
    onSelectionChange(selection);
  }

  function render(): void {
    panel.hidden = selection === null;
    if (!selection) {
      content.replaceChildren();
      actions.markPlaces([]);
    } else if (selection.kind === "place") {
      if (apartment) {
        content.replaceChildren(buildPlaceDetails(selection.place, origin(apartment), backToApartment, actions.travel));
      }
    } else if (selection.kind === "building") {
      content.replaceChildren(buildBuildingDetails(selection.building, actions));
    } else {
      content.replaceChildren(buildApartmentDetails(selection.apartment, actions));
    }
  }

  return {
    show(next) {
      panel.classList.remove("off-screen");
      selection = next;
      if (next.kind !== "place") {
        apartment = next;
      }
      render();
      // Its entrance (src/livelyLook.css) plays now, and not again when a redraw replaces what's showing.
      content.dataset.entering = "true";
      panel.scrollTop = 0;
      if (isStackedLayout()) {
        panel.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
      }
    },
    refresh() {
      delete content.dataset.entering;
      render();
    },
    refreshRentBar() {
      const bar = content.querySelector(".rent-bar");
      const scale = actions.rentScale?.() ?? null;
      const rent = selection?.kind === "building" ? lowestRent(selection.building) : null;
      if (bar && scale && rent !== null) {
        delete content.dataset.entering;
        bar.replaceWith(buildRentBar(rent, scale));
      }
    },
    setAside: (aside) => void panel.classList.toggle("off-screen", aside),
    coveredWidth: () => (panel.hidden || isStackedLayout() ? 0 : panel.offsetWidth),
  };
}
