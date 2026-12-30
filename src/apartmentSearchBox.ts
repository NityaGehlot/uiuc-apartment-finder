import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { searchBuildings } from "./apartmentSearch.ts";
import { type CampusBuilding, suggestBuildings } from "./myClasses.ts";
import { currentScreen, onScreenChange, type Screen } from "./screens.ts";

export interface ApartmentSearchBox {
  /** Gives the box the buildings on the map; it stays disabled until they've loaded. */
  setBuildings(buildings: BuildingWithDetails[]): void;
  /** Campus buildings, which the box also finds on the My classes screen. */
  setCampusBuildings(buildings: CampusBuilding[]): void;
}

/** One suggestion: an apartment building, or (on My classes) a campus building. */
type SearchMatch = { kind: "apartment"; building: BuildingWithDetails } | { kind: "campus"; building: CampusBuilding; abbreviation?: string };

/** How many of each kind My classes suggests, so both kinds fit in the list. */
const PER_KIND_ON_CLASSES = 4;

/**
 * The search box on the map, like Google Maps: suggestions appear while typing, and picking one (click,
 * or arrow keys and Enter) shows it on the map. It finds apartments, and on My classes campus buildings too.
 */
export function setUpApartmentSearchBox(handlers: {
  onPickApartment: (building: BuildingWithDetails) => void;
  onPickCampus: (building: CampusBuilding) => void;
}): ApartmentSearchBox {
  const input = document.querySelector<HTMLInputElement>("#apartment-search-input")!;
  const results = document.querySelector<HTMLUListElement>("#apartment-search-results")!;
  const message = document.querySelector<HTMLElement>("#apartment-search-message")!;

  let buildings: BuildingWithDetails[] = [];
  let campusBuildings: CampusBuilding[] = [];
  let matches: SearchMatch[] = [];
  /** Which suggestion the arrow keys are on; -1 when none. */
  let activeIndex = -1;
  const onClasses = () => currentScreen() === "classes";

  function showPlaceholder(): void {
    if (!input.disabled) {
      input.placeholder = onClasses() ? "Search apartments or campus buildings" : "Search apartments";
    }
  }
  // Both screens share this box, so it remembers each screen's own search and puts it back on return.
  const searchByScreen = new Map<Screen, string>();
  let shownFor = currentScreen();
  onScreenChange((screen) => {
    searchByScreen.set(shownFor, input.value);
    shownFor = screen;
    input.value = searchByScreen.get(screen) ?? "";
    showPlaceholder();
    closeResults();
  });

  input.addEventListener("input", showMatches);
  input.addEventListener("focus", () => {
    input.select(); // After a pick, typing replaces the old name instead of adding to it.
    showMatches();
  });
  // Waits a moment on blur so a click on a suggestion lands before the list closes.
  input.addEventListener("blur", () => setTimeout(closeResults, 150));
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const picked = matches[Math.max(activeIndex, 0)];
      if (picked) {
        pick(picked);
      }
    } else if (event.key === "Escape") {
      closeResults();
    }
  });

  function findMatches(query: string): SearchMatch[] {
    const campus = onClasses()
      ? suggestBuildings(query, campusBuildings).map(({ building, abbreviation }): SearchMatch => ({ kind: "campus", building, abbreviation }))
      : [];
    // A campus building that matches as typed means it wasn't a typo for an apartment.
    const apartments = searchBuildings(query, buildings, { guess: campus.length === 0 }).map((building): SearchMatch => ({ kind: "apartment", building }));
    if (!onClasses()) {
      return apartments;
    }
    return [...apartments.slice(0, PER_KIND_ON_CLASSES), ...campus.slice(0, PER_KIND_ON_CLASSES)];
  }

  function showMatches(): void {
    const query = input.value.trim();
    matches = findMatches(query);
    activeIndex = -1;
    results.replaceChildren(...matches.map(buildResult));
    setOpen(matches.length > 0);
    message.hidden = !(query && matches.length === 0);
    if (message.hidden) {
      return;
    }
    if (onClasses()) {
      message.textContent = `No apartments or campus buildings match "${query}". Try a street name.`;
    } else {
      message.replaceChildren(`No apartments match "${query}". Try a street name, or `, buildAddLink(), ".");
    }
  }

  function buildResult(match: SearchMatch, index: number): HTMLLIElement {
    const result = document.createElement("li");
    result.id = `apartment-search-result-${index}`;
    result.className = "apartment-search__result";
    result.setAttribute("role", "option");
    result.setAttribute("aria-selected", "false");
    const name = document.createElement("strong");
    name.textContent = match.building.name;
    result.append(name);
    if (onClasses()) {
      const kind = document.createElement("em");
      kind.className = `apartment-search__kind apartment-search__kind--${match.kind}`;
      kind.textContent = match.kind === "apartment" ? "Apartment" : "Campus building";
      result.append(kind);
    }
    const detail = match.kind === "apartment" ? (match.building.addressOnly ? "" : match.building.address) : (match.abbreviation ?? "");
    if (detail) {
      const address = document.createElement("span");
      address.textContent = detail;
      result.append(address);
    }
    // mousedown, not click, so the input keeps focus until the place is picked.
    result.addEventListener("mousedown", (event) => {
      event.preventDefault();
      pick(match);
    });
    return result;
  }

  function buildAddLink(): HTMLAnchorElement {
    const link = document.createElement("a");
    link.href = "#add-heading";
    link.textContent = "add it yourself";
    return link;
  }

  function moveActive(step: number): void {
    if (matches.length === 0) {
      return;
    }
    activeIndex = (activeIndex + step + matches.length) % matches.length;
    [...results.children].forEach((result, index) => result.setAttribute("aria-selected", String(index === activeIndex)));
    input.setAttribute("aria-activedescendant", `apartment-search-result-${activeIndex}`);
  }

  function pick(match: SearchMatch): void {
    input.value = match.building.name;
    closeResults();
    input.blur();
    if (match.kind === "apartment") {
      handlers.onPickApartment(match.building);
    } else {
      handlers.onPickCampus(match.building);
    }
  }

  function closeResults(): void {
    setOpen(false);
    message.hidden = true;
  }

  function setOpen(open: boolean): void {
    results.hidden = !open;
    input.setAttribute("aria-expanded", String(open));
    input.removeAttribute("aria-activedescendant");
  }

  return {
    setBuildings(latest) {
      buildings = latest;
      input.disabled = false;
      showPlaceholder();
    },
    setCampusBuildings(latest) {
      campusBuildings = latest;
    },
  };
}
