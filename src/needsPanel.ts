import { type ApartmentNeeds, describeMatchCount, type NeedsMatch, type NeedsResult, NO_NEEDS, parseNeeds } from "./apartmentNeeds.ts";
import { formatPerBed } from "./listings.ts";

const STORAGE_KEY = "apartmentNeeds";
const MATCHES_SHOWN_AT_FIRST = 5;

/** The part of the browser's saved settings the box uses, so tests can hand it a stand-in. */
type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

/** Where a signed-in person's needs are kept, so they come back on any device (src/needsService.ts). */
export interface NeedsStore {
  load(): Promise<ApartmentNeeds | null>;
  save(needs: ApartmentNeeds): Promise<void>;
}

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
  /**
   * Signing in: loads the needs saved in the account (or saves what's chosen now, if it has none) and
   * saves every change there. Null on signing out: changes stay in this browser only.
   */
  useAccount(store: NeedsStore | null): Promise<void>;
}

/** The "What are you looking for?" box in the Apartments side panel's Search tab, with its list of best matches. */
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
  const savedNote = document.querySelector<HTMLElement>("#needs-saved")!;
  const noPriceKeyRow = document.querySelector('#map-key .map-key__dot[data-kind="no-price"]')!.closest<HTMLElement>("li")!;

  let current = NO_NEEDS;
  try {
    current = parseNeeds(storage.getItem(STORAGE_KEY));
  } catch {
    // The browser blocked saved settings; start fresh.
  }
  let account: NeedsStore | null = null;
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

  /** Saves to the account, if signed in, and says so under the box, so a failed save never goes unnoticed. */
  const saveToAccount = (needs: ApartmentNeeds) => {
    const store = account;
    if (!store) {
      return;
    }
    store.save(needs).then(
      () => {
        if (account === store) {
          savedNote.dataset.kind = "info";
          savedNote.textContent = `Saved to your account at ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
        }
      },
      () => {
        // The answers are still in this browser; the next change tries the account again.
        if (account === store) {
          savedNote.dataset.kind = "error";
          savedNote.textContent = "Couldn't save to your account. Your choices are kept in this browser for now.";
        }
      },
    );
  };

  const update = (needs: ApartmentNeeds) => {
    current = needs;
    shownCount = MATCHES_SHOWN_AT_FIRST;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(needs));
    } catch {
      // Not remembering the answers is fine; they still apply until the page reloads.
    }
    saveToAccount(needs);
    options.onChange(needs);
  };

  /**
   * Shows saved needs in the box. A saved choice the box doesn't offer (from an older version, or edited
   * by hand) shows as "Any", so it's dropped too: the box never filters by something it can't show.
   */
  const apply = (needs: ApartmentNeeds): ApartmentNeeds => {
    fill(needs);
    const shown = (select: HTMLSelectElement, value: number | null) => (value !== null && select.value === String(value) ? value : null);
    const priceShown = fields.rentRange.value === rentRangeValue(needs);
    return {
      ...needs,
      minRentPerBed: priceShown ? needs.minRentPerBed : null,
      maxRentPerBed: priceShown ? needs.maxRentPerBed : null,
      bedrooms: shown(fields.bedrooms, needs.bedrooms),
      maxWalkMinutes: shown(fields.maxWalkMinutes, needs.maxWalkMinutes),
    };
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

  current = apply(current);

  return {
    needs: () => current,
    showResults(result) {
      lastResult = result;
      results.hidden = result === null;
      noPriceKeyRow.hidden = result === null || result.noPriceCount === 0;
      if (result) {
        noPriceKeyRow.querySelector(".map-key__name")!.textContent = `No price or bedroom info (${result.noPriceCount})`;
      }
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
    async useAccount(store) {
      account = store;
      savedNote.textContent = "";
      if (!store) {
        return;
      }
      let saved: ApartmentNeeds | null = null;
      try {
        saved = await store.load();
      } catch {
        return; // Couldn't reach the account; the box keeps this browser's answers.
      }
      if (account !== store) {
        return; // Signed out or switched accounts meanwhile.
      }
      if (saved) {
        update(apply(saved));
      } else {
        saveToAccount(current);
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
