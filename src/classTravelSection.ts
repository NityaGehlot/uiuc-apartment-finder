import { type BusOption, clockTime, latestBusFor, MAX_WALK_TO_STOP_MINUTES, nextMeeting } from "./busPlanner.ts";
import { classSpots } from "./classMarkers.ts";
import { TRAVEL_MODES, type TravelPlanner, type Trip } from "./classTravel.ts";
import type { LatLng } from "./distance.ts";
import type { CampusClass } from "./myClasses.ts";
import { withIcon } from "./icons.ts";

const NO_BUS_YET = "Bus times aren't available right now.";

/**
 * Which bus, and when to leave for the class's next meeting: "22 Illini from Green & Wright to Illini Union ·
 * Leave by 7:58 AM for Mon's 8:30 AM class", ending "· Walking is faster (8 min)" when it is. The leave-by bus can be a different route from the fastest one.
 */
export function describeBus(trip: Trip | null | undefined, campusClass: CampusClass, now: Date, walk?: Trip | null): string {
  if (trip === undefined) {
    return "Finding a bus…";
  }
  if (trip === null || !trip.bus) {
    return NO_BUS_YET;
  }
  const { schedule, options } = trip.bus;
  // Where to get on and off, and the walk from the stop when it's a long one.
  const which = (option: BusOption) =>
    `${option.routeName} from ${option.boardStop} to ${option.alightStop}${option.walkFrom > MAX_WALK_TO_STOP_MINUTES ? `, then a ${option.walkFrom}-min walk` : ""}`;
  const meeting = campusClass.schedule ? nextMeeting(campusClass.schedule, now) : null;
  const classTime = meeting && `${meeting.day}'s ${clockTime(meeting.start)} class`;
  const departure = meeting && meeting.date <= schedule.feedEnd ? latestBusFor(schedule, options, meeting.date, meeting.start) : null;
  const parts = [which(departure?.option ?? options[0])];
  if (meeting && meeting.date > schedule.feedEnd) {
    parts.push(`MTD hasn't posted the schedule for ${classTime} yet`);
  } else if (meeting) {
    parts.push(departure ? `Leave by ${clockTime(departure.leaveAt)} for ${classTime}` : `No bus gets there in time for ${classTime}`);
  }
  if (trip.walkIsFaster) {
    parts.push(walk ? `Walking is faster (${walk.minutes} min)` : "Walking is faster");
  }
  return parts.join(" · ");
}

/**
 * "Getting to your classes" in an apartment's side panel: every class with its walking, biking,
 * driving, and bus times at once, like Google Maps' travel modes, and buttons that choose which mode's
 * route the map draws. It asks for the trips when shown and fills in as they arrive.
 */
export function buildClassTravel(from: LatLng, classes: CampusClass[], planner: TravelPlanner, now: () => Date = () => new Date()): HTMLElement {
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
    withIcon(button, icon, label);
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
            withIcon(time, icon, trip ? `${trip.minutes} min` : trip === null ? "—" : "…");
            time.setAttribute("aria-label", `${label}: ${trip ? `${trip.minutes} minutes` : trip === null ? "no route" : "loading"}`);
            const note = mode === "bus" && !planner.busAvailable ? NO_BUS_YET : trip?.note;
            if (note) {
              time.title = note;
            }
            times.append(time);
          }
          item.append(name, times);
          // With Bus chosen, which bus to take and when to leave, under the times.
          if (planner.mode() === "bus" && planner.busAvailable) {
            const bus = document.createElement("div");
            bus.className = "class-travel__bus";
            bus.textContent = describeBus(planner.trip("bus", from, campusClass), campusClass, now(), planner.trip("walk", from, campusClass));
            item.append(bus);
          }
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
