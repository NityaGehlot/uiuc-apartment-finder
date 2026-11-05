import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { averageWalkMinutes, type CampusClass } from "./myClasses.ts";

/**
 * Coloring apartment pins by the average walk to the person's classes. The colors are Google Maps'
 * four traffic colors, so they read the way Google Maps users expect; Google has no walking cutoffs,
 * so these are campus ones: an easy walk between classes, then longer, then probably a bus ride.
 */
export type WalkBand = "green" | "orange" | "red" | "darkred";

export function walkBand(minutes: number): WalkBand {
  if (minutes <= 10) {
    return "green";
  }
  if (minutes <= 15) {
    return "orange";
  }
  return minutes <= 25 ? "red" : "darkred";
}

/** Each building's average walk to the person's classes, in minutes; empty when they have no classes. */
export function walkMinutesByBuilding(buildings: BuildingWithDetails[], classes: CampusClass[]): Map<string, number> {
  const minutes = new Map<string, number>();
  for (const building of buildings) {
    const average = averageWalkMinutes(building, classes);
    if (average !== null) {
      minutes.set(building.id, average);
    }
  }
  return minutes;
}

const STORAGE_KEY = "colorPinsByWalk";

/** The part of the browser's saved settings the switch uses, so tests can hand it a stand-in. */
type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

export interface WalkColors {
  /** True while the switch is on and there are classes to walk to. */
  isOn(): boolean;
  setClassesAvailable(available: boolean): void;
}

/** The "Color pins by walk to my classes" switch, which also swaps the map key's blue rows for the walk colors. */
export function setUpWalkColors(options: { storage?: SettingsStorage; onChange: (on: boolean) => void }): WalkColors {
  const storage = options.storage ?? localStorage;
  const toggle = document.querySelector<HTMLInputElement>("#walk-colors-toggle")!;
  const hint = document.querySelector<HTMLElement>("#walk-colors-hint")!;
  const keyRows = (kinds: string[]) => kinds.map((kind) => document.querySelector(`#map-key .map-key__dot[data-kind="${kind}"]`)!.closest("li")!);
  const walkRows = keyRows(["walk-green", "walk-orange", "walk-red", "walk-darkred"]);
  // Blue pins become walk colors, so their rows would describe colors no longer on the map.
  const blueRows = keyRows(["building", "address"]);

  // Off unless the person turns it on: apartment pins stay blue by default (Nitya's choice).
  let wanted = false;
  try {
    wanted = storage.getItem(STORAGE_KEY) === "on";
  } catch {
    // The browser blocked saved settings; start with the switch off.
  }
  let classesAvailable = false;
  const isOn = () => wanted && classesAvailable;

  const render = () => {
    toggle.checked = wanted;
    toggle.disabled = !classesAvailable;
    hint.hidden = classesAvailable;
    for (const row of walkRows) {
      row.hidden = !isOn();
    }
    for (const row of blueRows) {
      row.hidden = isOn();
    }
  };

  hint.querySelector("a")!.addEventListener("click", (event) => {
    event.preventDefault();
    showMyClasses();
  });

  toggle.addEventListener("change", () => {
    wanted = toggle.checked;
    try {
      storage.setItem(STORAGE_KEY, wanted ? "on" : "off");
    } catch {
      // Not remembering the choice is fine; it still applies until the page reloads.
    }
    render();
    options.onChange(isOn());
  });
  render();

  return {
    isOn,
    setClassesAvailable(available) {
      const wasOn = isOn();
      classesAvailable = available;
      render();
      if (isOn() !== wasOn) {
        options.onChange(isOn());
      }
    },
  };
}

/** How far down the screen a section's heading lands when the app takes you to it, so the section fills the view. */
const SECTION_TOP_FRACTION = 0.2;

/**
 * Brings My classes into view with its heading a fifth of the way down the screen (not at the very top,
 * where the next section would fill the middle), and puts the cursor where you'd act next.
 */
function showMyClasses(): void {
  const section = document.querySelector<HTMLElement>("#classes-section")!;
  const top = section.getBoundingClientRect().top + window.scrollY - window.innerHeight * SECTION_TOP_FRACTION;
  window.scrollTo({ top, behavior: "smooth" });
  const nextStep = [
    document.querySelector<HTMLElement>("#classes-sign-in"),
    document.querySelector<HTMLElement>('#add-class-form input[name="name"]'),
  ].find((element) => element && !element.hidden && !element.closest("[hidden]"));
  nextStep?.focus({ preventScroll: true });
}
