import { friendlyError, validateName } from "./accounts.ts";
import type { AccountState } from "./accountService.ts";
import type { AppSettings, Settings } from "./appSettings.ts";
import { skyAt } from "./champaignSky.ts";
import { currentScreen, onScreenChange, showScreen } from "./screens.ts";
import { buildSkyline } from "./skyline.ts";

/** The parts of Settings, each with a row in the list and its own details; the address is #settings/{part}. */
const PARTS = ["profile", "password", "blocked", "sky", "motion", "map"] as const;
type Part = (typeof PARTS)[number];
const ACCOUNT_PARTS: readonly Part[] = ["profile", "password", "blocked"];

export interface SettingsPanelOptions {
  settings: Settings;
  account: {
    watch: (onChange: (state: AccountState) => void) => void;
    changeName: (name: string) => Promise<void>;
    sendPasswordReset: (email: string) => Promise<void>;
    /** False for someone who only signs in with Google, who has no password here. */
    usesPassword: () => boolean;
    signOut: () => Promise<void>;
    askToSignIn: () => void;
  };
  blockedPeople: { count: () => number; onChange: (listener: () => void) => void };
  /** Whether the list and the details take turns, instead of sitting side by side. */
  isPhone?: () => boolean;
}

/**
 * What the browser remembers with a Settings address, even after a reload: whether going back returns to the
 * screen Settings was opened from, or to the list. Otherwise going back could leave the app.
 */
type CameFrom = "app" | "list" | null;
const cameFrom = (): CameFrom => (history.state as { settingsFrom?: CameFrom } | null)?.settingsFrom ?? null;
const remember = (settingsFrom: CameFrom) => ({ settingsFrom });

/**
 * The Settings screen (index.html, #settings-section), opened by the gear: a list on the left and the
 * chosen setting beside it. On a phone the list comes first, and a setting covers it until you go back.
 */
export function setUpSettingsPanel(options: SettingsPanelOptions): void {
  const { settings, account, blockedPeople } = options;
  const isPhone = options.isPhone ?? (() => window.matchMedia("(max-width: 800px)").matches);
  const screen = document.querySelector<HTMLElement>("#settings-section")!;
  const gear = document.querySelector<HTMLButtonElement>("#settings-button")!;
  const signInButton = document.querySelector<HTMLButtonElement>("#settings-sign-in")!;
  const signOutButton = document.querySelector<HTMLButtonElement>("#settings-sign-out")!;
  const nameForm = document.querySelector<HTMLFormElement>("#settings-name-form")!;
  const nameInput = document.querySelector<HTMLInputElement>("#settings-name")!;
  const saveName = nameForm.querySelector<HTMLButtonElement>("button")!;
  const resetButton = document.querySelector<HTMLButtonElement>("#settings-reset-password")!;
  const rowFor = (part: Part) => screen.querySelector<HTMLButtonElement>(`[data-setting="${part}"]`)!;
  const detailsFor = (part: Part) => screen.querySelector<HTMLElement>(`#settings-${part}`)!;
  let profile: { name: string; username: string; email: string } | null = null;

  /** The part in the address, if there is one and it can be shown. */
  function partInAddress(): Part | null {
    const part = PARTS.find((each) => location.hash === `#settings/${each}`) ?? null;
    return part && !profile && ACCOUNT_PARTS.includes(part) ? null : part;
  }

  function render(): void {
    const isOpen = currentScreen() === "settings";
    if (isOpen) {
      gear.setAttribute("aria-current", "page");
    } else {
      gear.removeAttribute("aria-current");
    }
    const chosen = partInAddress();
    // Beside the list there's always something showing; on a phone (src/settings.css) it waits to be opened.
    const showing = chosen ?? (profile ? "profile" : "sky");
    screen.dataset.open = String(chosen !== null);
    for (const part of PARTS) {
      detailsFor(part).hidden = part !== showing;
      rowFor(part).setAttribute("aria-current", String(part === showing));
    }
  }

  function openPart(part: Part): void {
    const address = `#settings/${part}`;
    if (isPhone()) {
      history.pushState(remember("list"), "", address);
    } else {
      history.replaceState(history.state, "", address);
    }
    say(detailsFor(part), "");
    render();
    if (isPhone()) {
      window.scrollTo({ top: 0 });
      screen.querySelector<HTMLElement>("#settings-to-list")!.focus();
    }
  }

  gear.addEventListener("click", () => {
    if (currentScreen() !== "settings") {
      showScreen("settings");
      history.replaceState(remember("app"), "", location.href);
      window.scrollTo({ top: 0 });
    }
  });
  for (const part of PARTS) {
    rowFor(part).addEventListener("click", () => openPart(part));
  }
  screen.querySelector("#settings-back")!.addEventListener("click", () => {
    if (cameFrom() === "app") {
      history.back();
    } else {
      showScreen("home");
    }
  });
  screen.querySelector("#settings-to-list")!.addEventListener("click", () => {
    if (cameFrom() === "list") {
      history.back();
    } else {
      history.replaceState(history.state, "", "#settings");
      render();
    }
  });
  onScreenChange(render);
  window.addEventListener("hashchange", render);

  /** Shows how something went at the end of a setting's details. */
  function say(details: HTMLElement, message: string, kind: "info" | "error" | "success" = "info"): void {
    const status = details.querySelector<HTMLElement>(":scope > .form-status")!;
    status.textContent = message;
    status.dataset.kind = kind;
  }

  /** Runs an account change with its button resting, then says how it went. */
  async function run(button: HTMLButtonElement, details: HTMLElement, busy: string, action: () => Promise<void>, done: string): Promise<void> {
    button.disabled = true;
    say(details, busy);
    try {
      await action();
      say(details, done, "success");
    } catch (error) {
      say(details, friendlyError(error), "error");
    } finally {
      button.disabled = false;
    }
  }

  connectChoice("sky", "sky");
  connectChoice("motion", "motion");
  connectChoice("map", "startMap");

  /** One setting kept on this device: a choice in its details, and what it's set to in the list. */
  function connectChoice<Key extends keyof AppSettings>(part: Part, key: Key): void {
    const choices = [...detailsFor(part).querySelectorAll<HTMLInputElement>("input[type=radio]")];
    const showValue = () => {
      const picked = choices.find((choice) => choice.value === settings.all()[key])!;
      picked.checked = true;
      rowFor(part).querySelector(".settings-row__value")!.textContent = picked.closest("label")!.querySelector(".settings-choice__name")!.textContent;
    };
    for (const choice of choices) {
      choice.addEventListener("change", () => {
        settings.set(key, choice.value as AppSettings[Key]);
        showValue();
        say(detailsFor(part), "Saved on this device.", "success");
      });
    }
    showValue();
  }

  for (const picture of screen.querySelectorAll<HTMLElement>(".settings-sky")) {
    picture.dataset.sky ??= skyAt(new Date());
    picture.append(buildSkyline());
  }

  signInButton.addEventListener("click", account.askToSignIn);

  function showProfile(): void {
    for (const each of screen.querySelectorAll<HTMLElement>("[data-needs-account]")) {
      each.hidden = !profile;
    }
    signInButton.hidden = profile !== null;
    const name = profile?.name ?? "";
    for (const initial of screen.querySelectorAll("[data-needs-account] .settings-initial, .settings-initial--large")) {
      initial.textContent = [...name][0]?.toUpperCase() ?? "";
    }
    rowFor("profile").querySelector(".settings-profile-row__name")!.textContent = name;
    nameInput.value = name;
    restSaveName();
    screen.querySelector("#settings-username")!.textContent = profile?.username ?? "";
    screen.querySelector("#settings-email")!.textContent = profile?.email ?? "";
  }

  /** Save rests until the name is different from the saved one. */
  function restSaveName(): void {
    saveName.disabled = nameInput.value.trim() === (profile?.name ?? "");
  }
  nameInput.addEventListener("input", restSaveName);

  nameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const problem = validateName(name);
    if (problem) {
      say(detailsFor("profile"), problem, "error");
      return;
    }
    const save = async () => {
      await account.changeName(name);
      if (profile) {
        profile = { ...profile, name };
        showProfile();
      }
    };
    void run(saveName, detailsFor("profile"), "Saving…", save, "Name saved.").then(restSaveName);
  });

  resetButton.addEventListener("click", () => {
    const email = profile?.email ?? "";
    void run(resetButton, detailsFor("password"), "Sending…", () => account.sendPasswordReset(email), `Check ${email} for a link to choose a new password.`);
  });

  signOutButton.addEventListener("click", () => void run(signOutButton, detailsFor("profile"), "Signing out…", account.signOut, ""));

  function showBlocked(): void {
    const count = blockedPeople.count();
    rowFor("blocked").querySelector(".settings-row__value")!.textContent = count === 0 ? "None" : String(count);
    screen.querySelector<HTMLElement>("#settings-nobody-blocked")!.hidden = count > 0;
  }
  blockedPeople.onChange(showBlocked);
  showBlocked();

  account.watch((state) => {
    profile = state.status === "signed-in" ? state.profile : null;
    showProfile();
    for (const part of ACCOUNT_PARTS) {
      say(detailsFor(part), "");
    }
    const usesPassword = account.usesPassword();
    resetButton.hidden = !usesPassword;
    screen.querySelector<HTMLElement>("#settings-google-note")!.hidden = usesPassword;
    render();
  });
  render();
}
