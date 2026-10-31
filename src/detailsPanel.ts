import { buildApartmentDetails } from "./apartmentDetails.ts";
import { type BuildingActions, buildBuildingDetails } from "./buildingDetails.ts";
import type { MapSelection } from "./mapView.ts";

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
  /** How much of the map the panel covers right now, in pixels from its right edge. */
  coveredWidth(): number;
}

/** The panel inside the map's frame: hidden until a pin is chosen, then that apartment's details. */
export function setUpDetailsPanel(actions: BuildingActions, onClose: () => void): DetailsPanel {
  const panel = document.querySelector<HTMLElement>("#details-panel")!;
  const closeButton = document.querySelector<HTMLButtonElement>("#details-close")!;
  const content = document.querySelector<HTMLElement>("#details-content")!;
  let selection: MapSelection | null = null;

  closeButton.addEventListener("click", () => {
    selection = null;
    render();
    onClose();
  });

  function render(): void {
    panel.hidden = selection === null;
    if (!selection) {
      content.replaceChildren();
    } else if (selection.kind === "building") {
      content.replaceChildren(buildBuildingDetails(selection.building, actions));
    } else {
      content.replaceChildren(buildApartmentDetails(selection.apartment));
    }
  }

  return {
    show(next) {
      selection = next;
      render();
      panel.scrollTop = 0;
      if (isStackedLayout()) {
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    refresh: render,
    coveredWidth: () => (panel.hidden || isStackedLayout() ? 0 : panel.offsetWidth),
  };
}
