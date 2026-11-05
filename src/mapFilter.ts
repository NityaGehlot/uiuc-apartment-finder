/**
 * The map key doubles as a filter: clicking a row hides that kind of pin, on both the flat and 3D
 * maps, by adding a class like "hide-pins-leased" to the map section that the stylesheet acts on.
 */
export const PIN_KINDS = ["building", "address", "leased", "no-price", "class", "manual", "nearby"] as const;
export type PinKind = (typeof PIN_KINDS)[number];

const STORAGE_KEY = "hiddenMapPins";

/** The part of the browser's saved settings the filter uses, so tests can hand it a stand-in. */
type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

/** Which kinds someone hid last time, ignoring anything unknown. */
export function parseHiddenKinds(saved: string | null): PinKind[] {
  try {
    const parsed: unknown = JSON.parse(saved ?? "[]");
    if (Array.isArray(parsed)) {
      return PIN_KINDS.filter((kind) => parsed.includes(kind));
    }
  } catch {
    // An unreadable saved choice just means every pin shows.
  }
  return [];
}

export function setUpMapFilter(storage: SettingsStorage = localStorage): void {
  const mapSection = document.querySelector<HTMLElement>("#map-section")!;
  const showAllButton = document.querySelector<HTMLButtonElement>("#map-key-show-all")!;
  const toggles = [...document.querySelectorAll<HTMLButtonElement>("#map-key .map-key__toggle")];

  let hidden = new Set<PinKind>();
  try {
    hidden = new Set(parseHiddenKinds(storage.getItem(STORAGE_KEY)));
  } catch {
    // The browser blocked saved settings; start with every pin showing.
  }

  const apply = () => {
    for (const kind of PIN_KINDS) {
      mapSection.classList.toggle(`hide-pins-${kind}`, hidden.has(kind));
    }
    for (const toggle of toggles) {
      toggle.setAttribute("aria-pressed", String(!hidden.has(toggle.dataset.kind as PinKind)));
    }
    showAllButton.hidden = hidden.size === 0;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify([...hidden]));
    } catch {
      // Not remembering the choice is fine; it still applies until the page reloads.
    }
  };

  for (const toggle of toggles) {
    toggle.addEventListener("click", () => {
      const kind = toggle.dataset.kind as PinKind;
      if (!hidden.delete(kind)) {
        hidden.add(kind);
      }
      apply();
    });
  }
  showAllButton.addEventListener("click", () => {
    hidden.clear();
    apply();
  });
  apply();
}
