import { growPhoto } from "./growingPhoto.ts";
import { type ApartmentNeeds, describeMatchCount, type NeedsMatch, type NeedsResult, NO_NEEDS, parseNeeds } from "./apartmentNeeds.ts";
import { type BuildingPhoto, loadPhotoAddress, photoSource } from "./buildingPhoto.ts";
import { icon } from "./icons.ts";
import { formatPerBed } from "./listings.ts";

const STORAGE_KEY = "apartmentNeeds";
/** Matches on each page of the list: three rows of two. The arrows swap in the next six. */
const MATCHES_PER_PAGE = 6;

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
  /** Where a building's photo is; tests hand in a stand-in for Mapillary. */
  photoAddress?: (photo: BuildingPhoto) => Promise<string | null>;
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
  const pages = document.querySelector<HTMLElement>("#needs-pages")!;
  const previousButton = document.querySelector<HTMLButtonElement>("#needs-previous")!;
  const nextButton = document.querySelector<HTMLButtonElement>("#needs-next")!;
  const pageLabel = document.querySelector<HTMLElement>("#needs-page")!;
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
  /** The page showing, counting from 0. */
  let page = 0;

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
    page = 0;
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
  const turnPage = (step: number) => {
    page += step;
    if (lastResult) {
      renderMatches(lastResult);
    }
  };
  previousButton.addEventListener("click", () => turnPage(-1));
  nextButton.addEventListener("click", () => turnPage(1));

  function renderMatches(result: NeedsResult): void {
    const pageCount = Math.max(1, Math.ceil(result.matches.length / MATCHES_PER_PAGE));
    // Fewer matches than before can leave the page past the end; show the last one instead.
    page = Math.min(Math.max(page, 0), pageCount - 1);
    const first = page * MATCHES_PER_PAGE;
    const card = { onPick: options.onPick, photoAddress: options.photoAddress ?? loadPhotoAddress, walkTo: current.walkTo };
    matchList.replaceChildren(...result.matches.slice(first, first + MATCHES_PER_PAGE).map((match) => buildMatchItem(match, card)));
    pages.hidden = pageCount === 1;
    pageLabel.textContent = `Page ${page + 1} of ${pageCount}`;
    previousButton.disabled = page === 0;
    nextButton.disabled = page === pageCount - 1;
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

/**
 * A match as a card, photo first like Airbnb's and Zillow's: the building's street-level photo (or a
 * building tile when there's none) with the minutes on it, then the price in big type, then the name.
 */
export function buildMatchItem(
  match: NeedsMatch,
  card: { onPick: (buildingId: string) => void; photoAddress: (photo: BuildingPhoto) => Promise<string | null>; walkTo: ApartmentNeeds["walkTo"] },
): HTMLLIElement {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "needs-match";

  const media = document.createElement("span");
  media.className = "needs-match__media";
  const showTile = () => {
    media.dataset.empty = "true";
    media.querySelector("img")?.remove();
    media.querySelector(".needs-match__credit")?.remove();
    media.prepend(icon("building"));
  };
  const { photo } = match.building;
  if (photo) {
    const image = document.createElement("img");
    image.alt = `Street-level photo of ${match.building.name}`;
    image.loading = "lazy";
    image.addEventListener("error", showTile);
    const credit = document.createElement("span");
    credit.className = "needs-match__credit";
    credit.textContent = photoSource(photo);
    media.append(image, credit);
    void card.photoAddress(photo).then((address) => (address ? (image.src = address) : showTile()), showTile);
  } else {
    showTile();
  }
  const badge = document.createElement("span");
  badge.className = "needs-match__badge";
  badge.textContent = `${match.walkMinutes} min ${card.walkTo === "classes" ? "to class" : "to the Quad"}`;
  media.append(badge);

  const name = document.createElement("span");
  name.className = "needs-match__name";
  name.textContent = match.building.name;
  button.append(media);
  if (match.rentPerBed) {
    const price = document.createElement("span");
    price.className = "needs-match__price";
    price.textContent = formatPerBed(match.rentPerBed.min, match.rentPerBed.max);
    button.append(price);
  }
  button.append(name);
  button.addEventListener("click", () => {
    // First, since opening the panel can move or hide the card.
    growPhoto(media.querySelector("img"));
    card.onPick(match.building.id);
  });
  item.append(button);
  return item;
}
