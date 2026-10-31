import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { searchBuildings } from "./apartmentSearch.ts";

export interface ApartmentSearchBox {
  /** Gives the box the buildings on the map; it stays disabled until they've loaded. */
  setBuildings(buildings: BuildingWithDetails[]): void;
}

/**
 * The "Find an apartment" box: suggestions appear while typing, and picking one (click, or arrow
 * keys and Enter) shows that building on the map.
 */
export function setUpApartmentSearchBox(onPick: (building: BuildingWithDetails) => void): ApartmentSearchBox {
  const input = document.querySelector<HTMLInputElement>("#apartment-search-input")!;
  const results = document.querySelector<HTMLUListElement>("#apartment-search-results")!;
  const message = document.querySelector<HTMLElement>("#apartment-search-message")!;

  let buildings: BuildingWithDetails[] = [];
  let matches: BuildingWithDetails[] = [];
  /** Which suggestion the arrow keys are on; -1 when none. */
  let activeIndex = -1;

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

  function showMatches(): void {
    const query = input.value.trim();
    matches = searchBuildings(query, buildings);
    activeIndex = -1;
    results.replaceChildren(...matches.map(buildResult));
    setOpen(matches.length > 0);
    message.hidden = !(query && matches.length === 0);
    if (!message.hidden) {
      message.replaceChildren(`No apartments match "${query}". Try a street name, or `, buildAddLink(), ".");
    }
  }

  function buildResult(building: BuildingWithDetails, index: number): HTMLLIElement {
    const result = document.createElement("li");
    result.id = `apartment-search-result-${index}`;
    result.className = "apartment-search__result";
    result.setAttribute("role", "option");
    result.setAttribute("aria-selected", "false");
    const name = document.createElement("strong");
    name.textContent = building.name;
    result.append(name);
    if (building.address && !building.addressOnly) {
      const address = document.createElement("span");
      address.textContent = building.address;
      result.append(address);
    }
    // mousedown, not click, so the input keeps focus until the building is picked.
    result.addEventListener("mousedown", (event) => {
      event.preventDefault();
      pick(building);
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

  function pick(building: BuildingWithDetails): void {
    input.value = building.name;
    closeResults();
    input.blur();
    onPick(building);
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
      input.placeholder = "Name or address, e.g. Seven07";
    },
  };
}
