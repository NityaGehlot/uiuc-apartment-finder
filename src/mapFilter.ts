/**
 * The map key doubles as a filter: clicking a row hides that kind of pin, on both the flat and 3D
 * maps, by adding a class like "hide-pins-leased" to the map section that the stylesheet acts on.
 */
export const PIN_KINDS = ["building", "address", "leased", "no-price", "class", "manual", "nearby"] as const;
export type PinKind = (typeof PIN_KINDS)[number];

/**
 * Saved under a new name since apartments with no price or bedroom info started hidden (2026-11-15), so
 * that change reaches people who saved choices before it; their other choices carry over.
 */
const STORAGE_KEY = "hiddenMapPins.v2";
const OLD_STORAGE_KEY = "hiddenMapPins";
/**
 * Hidden until someone asks for them: with a filter set, the map shows only apartments that match, and
 * the ones we can't check (no price or bedroom info) are one click on their key row away.
 */
const HIDDEN_AT_FIRST: PinKind[] = ["no-price"];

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

/**
 * Sets up the key's rows. `onChange` hears which kinds are hidden, at the start and after every click,
 * for what CSS can't hide, like the routes the map draws to your classes.
 */
export function setUpMapFilter(storage: SettingsStorage = localStorage, onChange: (hidden: ReadonlySet<PinKind>) => void = () => {}): void {
  const mapSection = document.querySelector<HTMLElement>("#map-section")!;
  const showAllButton = document.querySelector<HTMLButtonElement>("#map-key-show-all")!;
  const toggles = [...document.querySelectorAll<HTMLButtonElement>("#map-key .map-key__toggle")];

  let hidden = new Set<PinKind>(HIDDEN_AT_FIRST);
  try {
    const saved = storage.getItem(STORAGE_KEY);
    hidden = new Set(saved === null ? [...parseHiddenKinds(storage.getItem(OLD_STORAGE_KEY)), ...HIDDEN_AT_FIRST] : parseHiddenKinds(saved));
  } catch {
    // The browser blocked saved settings; start with the usual pins showing.
  }
  /** Show all is offered only when something besides the usual is hidden. */
  const onlyTheUsualHidden = () => hidden.size === HIDDEN_AT_FIRST.length && HIDDEN_AT_FIRST.every((kind) => hidden.has(kind));

  const apply = () => {
    for (const kind of PIN_KINDS) {
      mapSection.classList.toggle(`hide-pins-${kind}`, hidden.has(kind));
    }
    for (const toggle of toggles) {
      toggle.setAttribute("aria-pressed", String(!hidden.has(toggle.dataset.kind as PinKind)));
    }
    showAllButton.hidden = hidden.size === 0 || onlyTheUsualHidden();
    onChange(new Set(hidden));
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
