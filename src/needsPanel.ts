import { type ApartmentNeeds, describeMatchCount, type NeedsMatch, type NeedsResult, NO_NEEDS, parseNeeds } from "./apartmentNeeds.ts";
import { formatPerBed } from "./listings.ts";

const STORAGE_KEY = "apartmentNeeds";
const MATCHES_SHOWN_AT_FIRST = 5;

/** The part of the browser's saved settings the box uses, so tests can hand it a stand-in. */
type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

export interface NeedsPanelOptions {
  storage?: SettingsStorage;
  onChange: (needs: ApartmentNeeds) => void;
  /** Opens a matching building on the map. */
  onPick: (buildingId: string) => void;
}

export interface NeedsPanel {
  needs(): ApartmentNeeds;
  /** Shows the matches, or hides the results (and the no-price key row) when nothing has been chosen (null). */
  showResults(result: NeedsResult | null): void;
  /** "My classes" can only be chosen once the person has added classes. */
  setClassesAvailable(available: boolean): void;
}

/** The "What are you looking for?" box above the map, with its list of best matches. */
export function setUpNeedsPanel(options: NeedsPanelOptions): NeedsPanel {
  const storage = options.storage ?? localStorage;
  const form = document.querySelector<HTMLFormElement>("#needs-form")!;
  const fields = {
    rentRange: form.elements.namedItem("rentRange") as HTMLSelectElement,
    bedrooms: form.elements.namedItem("bedrooms") as HTMLSelectElement,
    maxWalkMinutes: form.elements.namedItem("maxWalkMinutes") as HTMLSelectElement,
    walkTo: form.elements.namedItem("walkTo") as HTMLSelectElement,
    hideFullyLeased: form.elements.namedItem("hideFullyLeased") as HTMLInputElement,
  };
  const classesOption = fields.walkTo.querySelector<HTMLOptionElement>('option[value="classes"]')!;
  const results = document.querySelector<HTMLElement>("#needs-results")!;
  const count = document.querySelector<HTMLElement>("#needs-count")!;
  const matchList = document.querySelector<HTMLOListElement>("#needs-matches")!;
  const moreButton = document.querySelector<HTMLButtonElement>("#needs-more")!;
  const noPriceKeyRow = document.querySelector('#map-key .map-key__dot[data-kind="no-price"]')!.closest<HTMLElement>("li")!;

  let current = NO_NEEDS;
  try {
    current = parseNeeds(storage.getItem(STORAGE_KEY));
  } catch {
    // The browser blocked saved settings; start fresh.
  }
  let lastResult: NeedsResult | null = null;
  let shownCount = MATCHES_SHOWN_AT_FIRST;

  const fill = (needs: ApartmentNeeds) => {
    fields.rentRange.value = rentRangeValue(needs);
    fields.bedrooms.value = needs.bedrooms === null ? "" : String(needs.bedrooms);
    fields.maxWalkMinutes.value = needs.maxWalkMinutes === null ? "" : String(needs.maxWalkMinutes);
    fields.walkTo.value = needs.walkTo;
    fields.hideFullyLeased.checked = needs.hideFullyLeased;
  };

  const read = (): ApartmentNeeds => {
    const whole = (text: string) => (text.trim() === "" ? null : Number(text));
    // Ranges are written "600-800"; "-600" is "under $600" and "1500-" is "$1,500 and up".
    const [low = "", high = ""] = fields.rentRange.value.split("-");
    return {
      minRentPerBed: whole(low),
      maxRentPerBed: whole(high),
      bedrooms: whole(fields.bedrooms.value),
      maxWalkMinutes: whole(fields.maxWalkMinutes.value),
      walkTo: fields.walkTo.value === "classes" && !classesOption.disabled ? "classes" : "quad",
      hideFullyLeased: fields.hideFullyLeased.checked,
    };
  };

  const update = (needs: ApartmentNeeds) => {
    current = needs;
    shownCount = MATCHES_SHOWN_AT_FIRST;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(needs));
    } catch {
      // Not remembering the answers is fine; they still apply until the page reloads.
    }
    options.onChange(needs);
  };

  form.addEventListener("change", () => update(read()));
  form.addEventListener("submit", (event) => event.preventDefault());
  document.querySelector<HTMLButtonElement>("#needs-clear")!.addEventListener("click", () => {
    fill(NO_NEEDS);
    update(NO_NEEDS);
  });
  moreButton.addEventListener("click", () => {
    shownCount += MATCHES_SHOWN_AT_FIRST;
    if (lastResult) {
      renderMatches(lastResult);
    }
  });

  function renderMatches(result: NeedsResult): void {
    matchList.replaceChildren(...result.matches.slice(0, shownCount).map((match) => buildMatchItem(match, options.onPick)));
    moreButton.hidden = result.matches.length <= shownCount;
  }

  fill(current);
  if (fields.rentRange.value !== rentRangeValue(current)) {
    // A saved price that isn't one of the ranges offered (e.g. from an older version) becomes "Any", matching the box.
    current = { ...current, minRentPerBed: null, maxRentPerBed: null };
  }

  return {
    needs: () => current,
    showResults(result) {
      lastResult = result;
      results.hidden = result === null;
      noPriceKeyRow.hidden = result === null || result.noPriceCount === 0;
      if (result) {
        count.textContent = describeMatchCount(result.matches.length, result.noPriceCount);
        renderMatches(result);
      }
    },
    setClassesAvailable(available) {
      classesOption.disabled = !available;
      classesOption.textContent = available ? "My classes (average)" : "My classes (add classes first)";
      if (!available && current.walkTo === "classes") {
        // Measure to the Main Quad for now, without forgetting the saved choice for when classes load.
        fields.walkTo.value = "quad";
        current = { ...current, walkTo: "quad" };
        options.onChange(current);
      }
    },
  };
}

/** The drop-down value for a saved range, e.g. "600-800", or "" (Any) when no price was chosen. */
function rentRangeValue(needs: ApartmentNeeds): string {
  if (needs.minRentPerBed === null && needs.maxRentPerBed === null) {
    return "";
  }
  return `${needs.minRentPerBed ?? ""}-${needs.maxRentPerBed ?? ""}`;
}

function buildMatchItem(match: NeedsMatch, onPick: (buildingId: string) => void): HTMLLIElement {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "needs-match";
  const name = document.createElement("span");
  name.className = "needs-match__name";
  name.textContent = match.building.name;
  const facts = document.createElement("span");
  facts.className = "needs-match__facts";
  const price = match.rentPerBed === null ? null : formatPerBed(match.rentPerBed.min, match.rentPerBed.max);
  facts.textContent = [price, `${match.walkMinutes} min walk`].filter(Boolean).join(" · ");
  button.append(name, facts);
  button.addEventListener("click", () => onPick(match.building.id));
  item.append(button);
  return item;
}
