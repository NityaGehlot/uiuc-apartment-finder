// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "../src/accountService.ts";
import { createSettings, type Settings } from "../src/appSettings.ts";
import { fillIcons } from "../src/icons.ts";
import { setUpSettingsPanel } from "../src/settingsPanel.ts";

let settings: Settings;
let tellAccount: (state: AccountState) => void;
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
const dialog = () => find<HTMLDialogElement>("#settings-dialog");
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const open = () => find("#settings-button").click();
const saveName = async (name: string) => {
  find<HTMLInputElement>("#settings-name").value = name;
  find<HTMLFormElement>("#settings-name-form").requestSubmit();
  await settle();
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  account.usesPassword.mockReturnValue(true);
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  fillIcons(document);
  settings = createSettings();
  setUpSettingsPanel({ settings, account });
});

describe("the Settings button", () => {
  it("is a labeled gear in the top bar that opens Settings, and Close closes it", () => {
    const button = find("#settings-button");
    expect(button.closest(".app-nav")).not.toBeNull();
    expect(button.getAttribute("aria-label")).toBe("Settings");
    expect(button.querySelector("svg")?.dataset.icon).toBe("settings");
    open();
    expect(dialog().open).toBe(true);
    find("#settings-dialog [data-close]").click();
    expect(dialog().open).toBe(false);
  });
});

describe("app settings", () => {
  it("show what's chosen, work without an account, and save as soon as they change", () => {
    tellAccount({ status: "signed-out" });
    open();
    for (const [id, key, value] of [["sky", "sky", "night"], ["motion", "motion", "off"], ["start-map", "startMap", "threeD"]] as const) {
      const select = find<HTMLSelectElement>(`#settings-${id}`);
      expect(select.value).toBe(settings.all()[key]);
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    expect(createSettings().all()).toEqual({ sky: "night", motion: "off", startMap: "threeD" });
    expect(find("#settings-status").textContent).toBe("Saved on this device.");
  });
});

describe("account settings", () => {
  it("offer to sign in when signed out, and hide what needs an account", () => {
    tellAccount({ status: "signed-out" });
    open();
    expect(find("#settings-account").hidden).toBe(true);
    find("#settings-sign-in").click();
    expect(dialog().open).toBe(false);
    expect(account.askToSignIn).toHaveBeenCalledOnce();
  });

  it("change the person's name", async () => {
    tellAccount(alex);
    open();
    expect(find("#settings-account").hidden).toBe(false);
    expect(find("#settings-signed-out").hidden).toBe(true);
    expect(find<HTMLInputElement>("#settings-name").value).toBe("Alex");
    await saveName("  Alex Kim ");
    expect(account.changeName).toHaveBeenCalledWith("Alex Kim");
    expect(find("#settings-account-status").textContent).toBe("Name saved.");
  });

  it("refuse an empty or too long name, and say why", async () => {
    tellAccount(alex);
    open();
    await saveName("   ");
    expect(find("#settings-account-status").textContent).toBe("Enter your name.");
    await saveName("a".repeat(500));
    expect(find("#settings-account-status").textContent).toMatch(/at most/);
    expect(account.changeName).not.toHaveBeenCalled();
  });

  it("say what went wrong when the name can't be saved", async () => {
    tellAccount(alex);
    account.changeName.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "auth/network-request-failed" }));
    await saveName("Sam");
    expect(find("#settings-account-status").textContent).toMatch(/internet connection/);
    expect(find("#settings-account-status").dataset.kind).toBe("error");
  });

  it("email a link for a new password to the account's own address", async () => {
    tellAccount(alex);
    find("#settings-password").click();
    await settle();
    expect(account.sendPasswordReset).toHaveBeenCalledWith("alex@example.com");
    expect(find("#settings-account-status").textContent).toBe("Check alex@example.com for a link to choose a new password.");
  });

  it("don't offer a password link to someone who signs in with Google", () => {
    account.usesPassword.mockReturnValue(false);
    tellAccount(alex);
    expect(find("#settings-password").hidden).toBe(true);
    expect(find("#settings-google-note").hidden).toBe(false);
  });

  it("hold the blocked people and Sign out", async () => {
    tellAccount(alex);
    expect(find("#blocked-people").closest("#settings-account")).not.toBeNull();
    find("#settings-sign-out").click();
    await settle();
    expect(account.signOut).toHaveBeenCalledOnce();
  });
});
