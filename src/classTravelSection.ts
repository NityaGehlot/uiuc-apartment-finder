import { type BusOption, clockTime, latestBusFor, MAX_WALK_TO_STOP_MINUTES, nextMeeting, scheduleDayFor } from "./busPlanner.ts";
import { classSpots } from "./classMarkers.ts";
import { TRAVEL_MODES, type TravelPlanner, type Trip } from "./classTravel.ts";
import type { LatLng } from "./distance.ts";
import type { CampusClass } from "./myClasses.ts";
import { icon, withIcon } from "./icons.ts";

const NO_BUS_YET = "Bus times aren't available right now.";

/**
 * Which bus, and when to leave for the class's next meeting: "22 Illini from Green & Wright to Illini Union ·
 * Leave by 7:58 AM for Mon's 8:30 AM class". For dates MTD hasn't posted, it's "Leave by about 7:58 AM …
 * (based on fall's schedule)". It ends "· Walking is faster (8 min)" when it is. The leave-by bus can be a
 * different route from the fastest one.
 */
export function describeBus(trip: Trip | null | undefined, campusClass: CampusClass, now: Date, walk?: Trip | null): string {
  if (trip === undefined) {
    return "Finding a bus…";
  }
  if (trip === null || !trip.bus) {
    return NO_BUS_YET;
  }
  // Where to get on and off, and the walk from the stop when it's a long one.
  const which = (option: BusOption) =>
    `${option.routeName} from ${option.boardStop} to ${option.alightStop}${option.walkFrom > MAX_WALK_TO_STOP_MINUTES ? `, then a ${option.walkFrom}-min walk` : ""}`;
  const { option, departure, meeting, scheduleDay } = busChoice(trip.bus, campusClass, now);
  const classTime = meeting && `${meeting.day}'s ${clockTime(meeting.start)} class`;
  const parts = [which(option)];
  if (meeting && !scheduleDay) {
    parts.push(`MTD hasn't posted the schedule for ${classTime} yet`);
  } else if (meeting && scheduleDay) {
    const from = scheduleDay.estimatedFrom;
    const leaveBy = departure && `Leave by ${from ? "about " : ""}${clockTime(departure.leaveAt)} for ${classTime}`;
    parts.push(`${leaveBy ?? `No bus gets there in time for ${classTime}`}${from ? ` (based on ${from}'s schedule)` : ""}`);
  }
  if (trip.walkIsFaster) {
    parts.push(walk ? `Walking is faster (${walk.minutes} min)` : "Walking is faster");
  }
  return parts.join(" · ");
}

/** The bus to show for a class: the latest one that makes its next meeting, or else the fastest. */
function busChoice(bus: NonNullable<Trip["bus"]>, campusClass: CampusClass, now: Date) {
  const { schedule, options } = bus;
  const meeting = campusClass.schedule ? nextMeeting(campusClass.schedule, now) : null;
  const scheduleDay = meeting && scheduleDayFor(schedule, meeting.date);
  const departure = scheduleDay ? latestBusFor(schedule, options, scheduleDay.date, meeting.start) : null;
  return { option: departure?.option ?? options[0], departure, meeting, scheduleDay };
}

/** Dark text on a light route color, white on a dark one. */
function textOn(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.5 ? "#13294b" : "#ffffff";
}

/** The route's number on its own MTD color, like the signs at the stop ("22" on purple for 22 Illini). */
function routeBadge(bus: NonNullable<Trip["bus"]>, option: BusOption): HTMLElement {
  const color = bus.schedule.routes[option.pattern.route]?.[1] ?? "#1d58a7";
  const badge = document.createElement("span");
  badge.className = "route-badge";
  badge.setAttribute("role", "img");
  badge.setAttribute("aria-label", option.routeName);
  badge.textContent = option.routeName.split(" ")[0];
  badge.style.backgroundColor = color;
  badge.style.color = textOn(color);
  return badge;
}

/** A bus trip drawn like Citymapper's: walk, ride, walk, each as wide as it takes. */
function buildCommuteStrip(bus: NonNullable<Trip["bus"]>, option: BusOption): HTMLElement {
  const strip = document.createElement("div");
  strip.className = "commute-strip";
  strip.setAttribute("role", "img");
  strip.setAttribute("aria-label", `Walk ${option.walkTo} min, ride ${option.routeName} ${option.ride} min, walk ${option.walkFrom} min`);
  const part = (mode: "walk" | "bus", minutes: number, ...content: (Node | string)[]) => {
    const piece = document.createElement("span");
    piece.className = "commute-strip__part";
    piece.dataset.mode = mode;
    piece.style.flexGrow = String(Math.max(minutes, 1));
    piece.append(...content, String(minutes));
    return piece;
  };
  strip.append(
    part("walk", option.walkTo, icon("walk")),
    part("bus", option.ride, routeBadge(bus, option)),
    part("walk", option.walkFrom, icon("walk")),
  );
  return strip;
}

/** Of walking, biking, and the bus, the quickest; driving is left out, since its time doesn't count parking. */
const FASTEST_AMONG = new Set(["walk", "bike", "bus"]);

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
            if (trip?.bus) {
              time.firstElementChild!.after(routeBadge(trip.bus, trip.bus.options[0]));
            }
            if (trip && FASTEST_AMONG.has(mode)) {
              time.dataset.minutes = String(trip.minutes);
            }
            time.setAttribute("aria-label", `${label}: ${trip ? `${trip.minutes} minutes` : trip === null ? "no route" : "loading"}`);
            const note = mode === "bus" && !planner.busAvailable ? NO_BUS_YET : trip?.note;
            if (note) {
              time.title = note;
            }
            times.append(time);
          }
          // The quickest way that doesn't need parking gets the orange mark.
          const timed = [...times.querySelectorAll<HTMLElement>("[data-minutes]")];
          const quickest = Math.min(...timed.map((chip) => Number(chip.dataset.minutes)));
          timed.find((chip) => Number(chip.dataset.minutes) === quickest)?.setAttribute("data-fastest", "true");
          item.append(name, times);
          // With Bus chosen, the trip as a strip, then which bus to take and when to leave.
          if (planner.mode() === "bus" && planner.busAvailable) {
            const busTrip = planner.trip("bus", from, campusClass);
            if (busTrip?.bus) {
              item.append(buildCommuteStrip(busTrip.bus, busChoice(busTrip.bus, campusClass, now()).option));
            }
            const bus = document.createElement("div");
            bus.className = "class-travel__bus";
            bus.textContent = describeBus(busTrip, campusClass, now(), planner.trip("walk", from, campusClass));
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
