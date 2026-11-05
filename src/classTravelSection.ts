import { classSpots } from "./classMarkers.ts";
import { TRAVEL_MODES, type TravelPlanner } from "./classTravel.ts";
import type { LatLng } from "./distance.ts";
import type { CampusClass } from "./myClasses.ts";

const NO_BUS_YET = "Bus trips aren't available yet: MTD's trip planner isn't working right now.";

/**
 * "Getting to your classes" in an apartment's side panel: every class with its walking, biking,
 * driving, and bus times at once, like Google Maps' travel modes, and buttons that choose which mode's
 * route the map draws. It asks for the trips when shown and fills in as they arrive.
 */
export function buildClassTravel(from: LatLng, classes: CampusClass[], planner: TravelPlanner): HTMLElement {
  const section = document.createElement("section");
  section.className = "class-travel";
  const heading = document.createElement("h4");
  heading.textContent = "Getting to your classes";
  const modes = document.createElement("div");
  modes.className = "class-travel__modes";
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Route shown on the map");
  const modeButtons = TRAVEL_MODES.map(({ mode, label, icon }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "class-travel__mode";
    button.dataset.mode = mode;
    button.textContent = `${icon} ${label}`;
    if (mode === "bus" && !planner.busAvailable) {
      button.disabled = true;
      button.title = NO_BUS_YET;
    }
    button.addEventListener("click", () => {
      planner.setMode(mode);
      render();
    });
    modes.append(button);
    return button;
  });
  const list = document.createElement("ul");
  list.className = "class-travel__list";
  section.append(heading, modes, list);

  const render = () => {
    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === planner.mode()));
    }
    list.replaceChildren(
      ...[...classes]
        .sort((a, b) => a.addedAt - b.addedAt)
        .map((campusClass) => {
          const item = document.createElement("li");
          const name = document.createElement("div");
          name.className = "class-travel__class";
          name.textContent = `${campusClass.name} · ${campusClass.buildingName}`;
          const times = document.createElement("div");
          times.className = "class-travel__times";
          for (const { mode, icon, label } of TRAVEL_MODES) {
            const trip = mode === "bus" && !planner.busAvailable ? null : planner.trip(mode, from, campusClass);
            const time = document.createElement("span");
            time.className = "class-travel__time";
            time.dataset.mode = mode;
            // "…" while it's on its way, "—" when there's no route.
            time.textContent = `${icon} ${trip ? `${trip.minutes} min` : trip === null ? "—" : "…"}`;
            time.setAttribute("aria-label", `${label}: ${trip ? `${trip.minutes} minutes` : trip === null ? "no route" : "loading"}`);
            const note = mode === "bus" && !planner.busAvailable ? NO_BUS_YET : trip?.note;
            if (note) {
              time.title = note;
            }
            times.append(time);
          }
          item.append(name, times);
          return item;
        }),
    );
  };

  const stop = planner.onChange(() => {
    if (!section.isConnected) {
      stop(); // The panel moved on to something else.
      return;
    }
    render();
  });
  render();
  void planner.plan(from, classSpots(classes));
  return section;
}
