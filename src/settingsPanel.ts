import { friendlyError, validateName } from "./accounts.ts";
import type { AccountState } from "./accountService.ts";
import type { AppSettings, Settings } from "./appSettings.ts";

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
}

/** The gear in the navigation bar and the Settings it opens: the account's, and this device's. */
export function setUpSettingsPanel({ settings, account }: SettingsPanelOptions): void {
  const dialog = document.querySelector<HTMLDialogElement>("#settings-dialog")!;
  const signedOutView = document.querySelector<HTMLElement>("#settings-signed-out")!;
  const accountView = document.querySelector<HTMLElement>("#settings-account")!;
  const nameForm = document.querySelector<HTMLFormElement>("#settings-name-form")!;
  const nameInput = document.querySelector<HTMLInputElement>("#settings-name")!;
  const passwordButton = document.querySelector<HTMLButtonElement>("#settings-password")!;
  const googleNote = document.querySelector<HTMLElement>("#settings-google-note")!;
  const signOutButton = document.querySelector<HTMLButtonElement>("#settings-sign-out")!;
  const accountStatus = document.querySelector<HTMLElement>("#settings-account-status")!;
  const deviceStatus = document.querySelector<HTMLElement>("#settings-status")!;
  let savedName = "";
  let email = "";

  const say = (message: string, kind: "info" | "error" | "success" = "info") => {
    accountStatus.textContent = message;
    accountStatus.dataset.kind = kind;
  };

  /** Runs an account change with its button resting, then says how it went. */
  async function run(button: HTMLButtonElement, busy: string, action: () => Promise<void>, done: string): Promise<void> {
    button.disabled = true;
    say(busy);
    try {
      await action();
      say(done, "success");
    } catch (error) {
      say(friendlyError(error), "error");
    } finally {
      button.disabled = false;
    }
  }

  document.querySelector("#settings-button")!.addEventListener("click", () => {
    nameInput.value = savedName;
    say("");
    deviceStatus.textContent = "";
    dialog.showModal();
  });
  dialog.querySelector("[data-close]")!.addEventListener("click", () => dialog.close());
  // Clicking the dimmed area outside closes it too.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  connectChoice("#settings-sky", "sky");
  connectChoice("#settings-motion", "motion");
  connectChoice("#settings-start-map", "startMap");

  function connectChoice<Key extends keyof AppSettings>(selector: string, key: Key): void {
    const select = document.querySelector<HTMLSelectElement>(selector)!;
    select.value = settings.all()[key];
    select.addEventListener("change", () => {
      settings.set(key, select.value as AppSettings[Key]);
      deviceStatus.textContent = "Saved on this device.";
    });
  }

  document.querySelector("#settings-sign-in")!.addEventListener("click", () => {
    dialog.close();
    account.askToSignIn();
  });

  nameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const problem = validateName(name);
    if (problem) {
      say(problem, "error");
      return;
    }
    const save = async () => {
      await account.changeName(name);
      savedName = name;
    };
    void run(nameForm.querySelector<HTMLButtonElement>("button")!, "Saving…", save, "Name saved.");
  });

  passwordButton.addEventListener("click", () => {
    const address = email;
    void run(passwordButton, "Sending…", () => account.sendPasswordReset(address), `Check ${address} for a link to choose a new password.`);
  });

  signOutButton.addEventListener("click", () => void run(signOutButton, "Signing out…", account.signOut, ""));

  account.watch((state) => {
    const signedIn = state.status === "signed-in";
    signedOutView.hidden = signedIn;
    accountView.hidden = !signedIn;
    savedName = signedIn ? state.profile.name : "";
    email = signedIn ? state.profile.email : "";
    nameInput.value = savedName;
    say("");
    const usesPassword = account.usesPassword();
    passwordButton.hidden = !usesPassword;
    googleNote.hidden = usesPassword;
  });
}
