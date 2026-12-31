// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "../src/accountService.ts";
import { createSettings, type Settings } from "../src/appSettings.ts";
import { fillIcons } from "../src/icons.ts";
import { currentScreen, setUpScreens } from "../src/screens.ts";
import { setUpSettingsPanel } from "../src/settingsPanel.ts";

let settings: Settings;
let tellAccount: (state: AccountState) => void;
let blocked: string[];
let blockedChanged: () => void;
let onPhone: boolean;
const account = {
  watch: (listener: (state: AccountState) => void) => void (tellAccount = listener),
  changeName: vi.fn(async (_name: string) => {}),
  sendPasswordReset: vi.fn(async (_email: string) => {}),
  usesPassword: vi.fn(() => true),
  signOut: vi.fn(async () => {}),
  askToSignIn: vi.fn(),
};
const alex: AccountState = { status: "signed-in", profile: { name: "Alex", username: "alex_k", email: "alex@example.com" } };

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const row = (part: string) => find(`[data-setting="${part}"]`);
const value = (part: string) => row(part).querySelector(".settings-row__value")!.textContent;
/** The part of Settings whose details are showing. */
const part = () => [...document.querySelectorAll<HTMLElement>(".settings-part")].filter((each) => !each.hidden).map((each) => each.id);
const choose = (name: string, choice: string) => find<HTMLInputElement>(`#settings-${name} input[value="${choice}"]`).click();
const saveName = async (name: string) => {
  find<HTMLInputElement>("#settings-name").value = name;
  find<HTMLFormElement>("#settings-name-form").requestSubmit();
  await settle();
};

function start(address = "/#chat"): void {
  history.replaceState(null, "", address);
  setUpScreens();
  setUpSettingsPanel({
    settings,
    account,
    blockedPeople: { count: () => blocked.length, onChange: (listener) => void (blockedChanged = listener) },
    isPhone: () => onPhone,
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  account.usesPassword.mockReturnValue(true);
  blocked = [];
  onPhone = false;
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  fillIcons(document);
  settings = createSettings();
  start();
});
afterEach(() => vi.restoreAllMocks());

describe("the Settings screen", () => {
  it("opens from the labeled gear in the top bar, as a screen of its own instead of a pop-up", () => {
    const gear = find("#settings-button");
    expect(gear.closest(".app-nav")).not.toBeNull();
    expect(gear.getAttribute("aria-label")).toBe("Settings");
    gear.click();
    expect(currentScreen()).toBe("settings");
    expect(location.hash).toBe("#settings");
    expect(gear.getAttribute("aria-current")).toBe("page");
    expect(find("#settings-section").closest("dialog")).toBeNull();
    expect(find("#settings-section").classList.contains("off-screen")).toBe(false);
    expect(find("#chat-section").classList.contains("off-screen")).toBe(true);
  });

  it("goes back with the arrow to where it was opened from", () => {
    const back = vi.spyOn(history, "back").mockReturnValue();
    find("#settings-button").click();
    expect(find("#settings-back").getAttribute("aria-label")).toBe("Back");
    find("#settings-back").click();
    expect(back).toHaveBeenCalledOnce();
  });

  it("still goes back to that screen after the page is reloaded, or another setting is picked", () => {
    const back = vi.spyOn(history, "back").mockReturnValue();
    find("#settings-button").click();
    row("motion").click();
    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
    setUpScreens();
    setUpSettingsPanel({ settings, account, blockedPeople: { count: () => 0, onChange: () => {} }, isPhone: () => false });
    find("#settings-back").click();
    expect(back).toHaveBeenCalledOnce();
  });

  it("goes Home with the arrow when Settings is the first thing opened", () => {
    start("/#settings");
    find("#settings-back").click();
    expect(currentScreen()).toBe("home");
  });

  it("lists every setting with an icon and what it's set to, and marks the one that's open", () => {
    tellAccount(alex);
    find("#settings-button").click();
    expect(part()).toEqual(["settings-profile"]);
    expect(row("profile").getAttribute("aria-current")).toBe("true");
    expect([value("sky"), value("motion"), value("map"), value("blocked")]).toEqual(["Champaign time", "Match my device", "Last one I used", "None"]);
    for (const each of ["password", "blocked", "sky", "motion", "map"]) {
      expect(row(each).querySelector("svg"), each).not.toBeNull();
      row(each).click();
      expect(part()).toEqual([`settings-${each}`]);
      expect(row(each).getAttribute("aria-current")).toBe("true");
    }
  });

  it("moves between settings on a computer without piling up pages to go back through", () => {
    find("#settings-button").click();
    const pages = history.length;
    row("motion").click();
    row("map").click();
    expect(location.hash).toBe("#settings/map");
    expect(history.length).toBe(pages);
  });

  it("shows the list first on a phone, then one setting at a time with its own way back", () => {
    onPhone = true;
    const back = vi.spyOn(history, "back").mockReturnValue();
    const screen = find("#settings-section");
    find("#settings-button").click();
    expect(screen.dataset.open).toBe("false");
    row("sky").click();
    expect(screen.dataset.open).toBe("true");
    expect(location.hash).toBe("#settings/sky");
    find("#settings-to-list").click();
    expect(back).toHaveBeenCalledOnce();
  });

  it("follows the browser's own Back button", () => {
    start("/#settings/map");
    expect(part()).toEqual(["settings-map"]);
    history.replaceState(null, "", "/#settings/sky");
    window.dispatchEvent(new Event("hashchange"));
    expect(part()).toEqual(["settings-sky"]);
  });

  it("ignores an address for a setting that doesn't exist", () => {
    start("/#settings/nonsense");
    expect(part()).toEqual(["settings-sky"]);
  });
});

describe("app settings", () => {
  it("work without an account, save as soon as they're picked, and show in the list", () => {
    tellAccount({ status: "signed-out" });
    choose("sky", "night");
    choose("motion", "off");
    choose("map", "threeD");
    expect(createSettings().all()).toEqual({ sky: "night", motion: "off", startMap: "threeD" });
    expect([value("sky"), value("motion"), value("map")]).toEqual(["Night", "Off", "3D map"]);
    expect(find("#settings-sky .form-status").textContent).toBe("Saved on this device.");
  });

  it("start on what was picked before", () => {
    settings.set("sky", "sunset");
    start("/#settings/sky");
    expect(find<HTMLInputElement>('#settings-sky input[value="sunset"]').checked).toBe(true);
  });

  it("show a picture of each sky", () => {
    for (const sky of ["sunrise", "day", "sunset", "night"]) {
      const picture = find(`#settings-sky input[value="${sky}"]`).closest("label")!.querySelector<HTMLElement>("[data-sky]")!;
      expect(picture.dataset.sky).toBe(sky);
      expect(picture.querySelector("svg")).not.toBeNull();
    }
    expect(find("#settings-sky input[value=auto]").closest("label")!.querySelector<HTMLElement>("[data-sky]")!.dataset.sky).toMatch(/sunrise|day|sunset|night/);
  });
});

describe("account settings", () => {
  it("are left out when signed out, with a way to sign in on top", () => {
    tellAccount({ status: "signed-out" });
    start("/#settings/password");
    tellAccount({ status: "signed-out" });
    expect(part()).toEqual(["settings-sky"]);
    for (const each of document.querySelectorAll<HTMLElement>("#settings-section [data-needs-account]")) {
      expect(each.hidden).toBe(true);
    }
    expect(find("#settings-sign-in").hidden).toBe(false);
    expect(find("#settings-sign-in .settings-initial svg")).not.toBeNull();
    find("#settings-sign-in").click();
    expect(account.askToSignIn).toHaveBeenCalledOnce();
  });

  it("open the one in the address once the account has loaded", () => {
    start("/#settings/password");
    tellAccount(alex);
    expect(part()).toEqual(["settings-password"]);
  });

  it("show who's signed in, and change their name everywhere on the screen", async () => {
    tellAccount(alex);
    expect(find("#settings-sign-in").hidden).toBe(true);
    expect(row("profile").textContent).toContain("Alex");
    expect(row("profile").querySelector(".settings-initial")!.textContent).toBe("A");
    expect(find("#settings-username").textContent).toBe("alex_k");
    expect(find<HTMLInputElement>("#settings-name").value).toBe("Alex");
    await saveName("  Sam Kim ");
    expect(account.changeName).toHaveBeenCalledWith("Sam Kim");
    expect(find("#settings-profile-status").textContent).toBe("Name saved.");
    expect(row("profile").textContent).toContain("Sam Kim");
    expect(find("#settings-profile .settings-initial").textContent).toBe("S");
  });

  it("only let the name be saved once it's different", async () => {
    tellAccount(alex);
    const save = find<HTMLButtonElement>("#settings-name-form button");
    const type = (name: string) => {
      find<HTMLInputElement>("#settings-name").value = name;
      find("#settings-name").dispatchEvent(new Event("input", { bubbles: true }));
    };
    expect(save.disabled).toBe(true);
    type("Sam");
    expect(save.disabled).toBe(false);
    type("Alex ");
    expect(save.disabled).toBe(true);
    type("Sam");
    await saveName("Sam");
    expect(save.disabled).toBe(true);
  });

  it("refuse an empty or too long name, and say why", async () => {
    tellAccount(alex);
    await saveName("   ");
    expect(find("#settings-profile-status").textContent).toBe("Enter your name.");
    await saveName("a".repeat(500));
    expect(find("#settings-profile-status").textContent).toMatch(/at most/);
    expect(account.changeName).not.toHaveBeenCalled();
  });

  it("say what went wrong when the name can't be saved, and keep the old one in the list", async () => {
    tellAccount(alex);
    account.changeName.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "auth/network-request-failed" }));
    await saveName("Sam");
    expect(find("#settings-profile-status").textContent).toMatch(/internet connection/);
    expect(row("profile").textContent).toContain("Alex");
  });

  it("email a link for a new password to the account's own address", async () => {
    tellAccount(alex);
    expect(find("#settings-email").textContent).toBe("alex@example.com");
    find("#settings-reset-password").click();
    await settle();
    expect(account.sendPasswordReset).toHaveBeenCalledWith("alex@example.com");
    expect(find("#settings-password-status").textContent).toBe("Check alex@example.com for a link to choose a new password.");
  });

  it("don't offer a password link to someone who signs in with Google", () => {
    account.usesPassword.mockReturnValue(false);
    tellAccount(alex);
    expect(find("#settings-reset-password").hidden).toBe(true);
    expect(find("#settings-google-note").hidden).toBe(false);
  });

  it("count the blocked people, as it changes", () => {
    tellAccount(alex);
    expect(find("#blocked-people").closest("#settings-blocked")).not.toBeNull();
    expect(find("#settings-nobody-blocked").hidden).toBe(false);
    blocked = ["sam", "pat"];
    blockedChanged();
    expect(value("blocked")).toBe("2");
    expect(find("#settings-nobody-blocked").hidden).toBe(true);
  });

  it("sign out", async () => {
    tellAccount(alex);
    find("#settings-sign-out").click();
    await settle();
    expect(account.signOut).toHaveBeenCalledOnce();
  });
});
