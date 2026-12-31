import type { MapChoice } from "./mapSwitcher.ts";

const STORAGE_KEY = "uiuc-apartment-finder:settings";

/** The app's own settings, kept in this browser so they work without an account. */
export interface AppSettings {
  /** "auto" follows the time in Champaign (src/champaignSky.ts). */
  sky: "auto" | SkyPhase;
  /** "auto" follows the device's own reduce-motion setting. */
  motion: "auto" | "off";
  startMap: "last" | MapChoice;
}

export type SkyPhase = "sunrise" | "day" | "sunset" | "night";

export interface Settings {
  all(): AppSettings;
  set<Key extends keyof AppSettings>(key: Key, value: AppSettings[Key]): void;
  onChange(listener: () => void): void;
}

/** What each setting can be; the first is what it starts as. */
const CHOICES: { [Key in keyof AppSettings]: readonly AppSettings[Key][] } = {
  sky: ["auto", "sunrise", "day", "sunset", "night"],
  motion: ["auto", "off"],
  startMap: ["last", "flat", "threeD"],
};

export function createSettings(storage: Pick<Storage, "getItem" | "setItem"> = localStorage): Settings {
  const current = load(storage);
  const listeners: (() => void)[] = [];
  applyMotion();

  /** The page's styles (src/tokens.css) and src/motion.ts read this. */
  function applyMotion(): void {
    document.documentElement.dataset.motion = current.motion;
  }

  return {
    all: () => ({ ...current }),
    set(key, value) {
      current[key] = value;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(current));
      } catch {
        // Private browsing may block storage; the setting still works until the page closes.
      }
      applyMotion();
      for (const listener of listeners) {
        listener();
      }
    },
    onChange: (listener) => void listeners.push(listener),
  };
}

/** The saved settings, with anything missing or damaged back to how it starts. */
function load(storage: Pick<Storage, "getItem">): AppSettings {
  let saved: Partial<Record<keyof AppSettings, unknown>> = {};
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") ?? {};
  } catch {
    // Blocked or damaged storage: start fresh.
  }
  const pick = <Key extends keyof AppSettings>(key: Key): AppSettings[Key] => CHOICES[key].find((choice) => choice === saved[key]) ?? CHOICES[key][0];
  return { sky: pick("sky"), motion: pick("motion"), startMap: pick("startMap") };
}
