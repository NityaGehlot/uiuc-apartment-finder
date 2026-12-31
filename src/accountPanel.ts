import { friendlyError, validateProfile, validateSignUp } from "./accounts.ts";
import {
  type AccountState,
  completeProfile,
  sendPasswordReset,
  signIn,
  signInWithGoogle,
  signOutOfAccount,
  signUp,
  watchAccount,
} from "./accountService.ts";
import { addShowPasswordButtons, setUpPasswordReset } from "./passwordHelp.ts";

/**
 * The person icon in the header and the dialog it opens. Signed out: Google, or email sign-in and
 * sign-up. Signed in with Google for the first time: choose a username. Signed in: the profile.
 */
export interface AccountPanel {
  /** Opens the account dialog, optionally with a note saying why (e.g. "Sign in to save apartments"). */
  open(reason?: string): void;
  /** Shows a name changed in Settings. */
  showName(name: string): void;
}

export function setUpAccountPanel(): AccountPanel {
  const button = document.querySelector<HTMLButtonElement>("#account-button")!;
  const buttonLabel = document.querySelector<HTMLElement>("#account-button-label")!;
  const dialog = document.querySelector<HTMLDialogElement>("#account-dialog")!;
  const views = {
    signedOut: document.querySelector<HTMLElement>("#signed-out-view")!,
    chooseUsername: document.querySelector<HTMLFormElement>("#choose-username-form")!,
    profile: document.querySelector<HTMLElement>("#profile-view")!,
  };
  const signInForm = document.querySelector<HTMLFormElement>("#sign-in-form")!;
  const signUpForm = document.querySelector<HTMLFormElement>("#sign-up-form")!;
  const tabs = { signIn: document.querySelector<HTMLButtonElement>("#sign-in-tab")!, signUp: document.querySelector<HTMLButtonElement>("#sign-up-tab")! };
  const googleButton = document.querySelector<HTMLButtonElement>("#google-sign-in-button")!;
  const googleStatus = document.querySelector<HTMLElement>("#google-status")!;

  const prompt = document.querySelector<HTMLElement>("#account-prompt")!;
  const open = (reason?: string) => {
    prompt.textContent = reason ?? "";
    prompt.hidden = !reason;
    if (!dialog.open) {
      dialog.showModal();
    }
  };
  button.addEventListener("click", () => open());
  dialog.querySelector("[data-close]")!.addEventListener("click", () => dialog.close());
  // Clicking the dimmed area outside the dialog closes it too.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  const showTab = (tab: "signIn" | "signUp") => {
    tabs.signIn.setAttribute("aria-selected", String(tab === "signIn"));
    tabs.signUp.setAttribute("aria-selected", String(tab === "signUp"));
    signInForm.hidden = tab !== "signIn";
    signUpForm.hidden = tab !== "signUp";
  };
  tabs.signIn.addEventListener("click", () => showTab("signIn"));
  tabs.signUp.addEventListener("click", () => showTab("signUp"));

  googleButton.addEventListener("click", async () => {
    googleButton.disabled = true;
    setStatus(googleStatus, "Opening Google…", "info");
    try {
      await signInWithGoogle();
      setStatus(googleStatus, "", "info");
    } catch (error) {
      setStatus(googleStatus, friendlyError(error), "error");
    } finally {
      googleButton.disabled = false;
    }
  });

  addShowPasswordButtons(dialog);
  setUpPasswordReset(signInForm, document.querySelector<HTMLButtonElement>("#forgot-password-button")!, sendPasswordReset);

  handleSubmit(signInForm, "Signing in…", async (fields) => {
    await signIn(fields.get("email"), fields.get("password"));
  });

  handleSubmit(signUpForm, "Creating your account…", async (fields) => {
    const input = { name: fields.get("name"), username: fields.get("username"), email: fields.get("email"), password: fields.get("password") };
    throwIfInvalid(validateSignUp(input));
    await signUp(input);
  });

  handleSubmit(views.chooseUsername, "Saving your profile…", async (fields) => {
    throwIfInvalid(validateProfile(fields.get("name"), fields.get("username")));
    await completeProfile(fields.get("name"), fields.get("username"));
  });

  const signOutButtons = [document.querySelector("#sign-out-button")!, document.querySelector("#cancel-username-button")!];
  for (const signOutButton of signOutButtons) {
    signOutButton.addEventListener("click", () => {
      void signOutOfAccount().catch((error: unknown) => setStatus(document.querySelector("#profile-status")!, friendlyError(error), "error"));
    });
  }

  watchAccount(showState);

  function showState(state: AccountState): void {
    views.signedOut.hidden = state.status !== "signed-out";
    views.chooseUsername.hidden = state.status !== "needs-username";
    views.profile.hidden = state.status !== "signed-in";
    if (state.status === "signed-in") {
      const { profile } = state;
      buttonLabel.textContent = profile.username;
      button.dataset.signedIn = "true";
      button.setAttribute("aria-label", `Your profile (${profile.username})`);
      document.querySelector("#profile-name")!.textContent = profile.name;
      document.querySelector("#profile-username")!.textContent = profile.username;
      document.querySelector("#profile-email")!.textContent = profile.email;
      for (const form of [signInForm, signUpForm, views.chooseUsername]) {
        form.reset();
      }
      clearStatuses();
      showTab("signIn");
      return;
    }
    buttonLabel.textContent = "Sign in";
    delete button.dataset.signedIn;
    button.setAttribute("aria-label", "Sign in or create an account");
    if (state.status === "needs-username") {
      // Pre-fill the name from Google, and make sure the person sees this step.
      const nameField = views.chooseUsername.elements.namedItem("name") as HTMLInputElement;
      if (!nameField.value) {
        nameField.value = state.suggestedName;
      }
      if (!dialog.open) {
        dialog.showModal();
      }
    }
  }

  function clearStatuses(): void {
    for (const status of dialog.querySelectorAll<HTMLElement>(".form-status")) {
      setStatus(status, "", "info");
    }
  }

  return { open, showName: (name) => (document.querySelector("#profile-name")!.textContent = name) };
}

/** Stops a form action with a message shown to the person, e.g. a username that's too short. */
function throwIfInvalid(problem: string | null): void {
  if (problem) {
    throw Object.assign(new Error(problem), { userMessage: problem });
  }
}

/** Reads a form's text fields by name. */
class FormFields {
  constructor(private readonly data: FormData) {}
  get(name: string): string {
    return String(this.data.get(name) ?? "");
  }
}

/** Shows progress while an account action runs, and a clear message if it fails. */
function handleSubmit(form: HTMLFormElement, busyMessage: string, action: (fields: FormFields) => Promise<void>): void {
  const status = form.querySelector<HTMLElement>(".form-status")!;
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    setStatus(status, busyMessage, "info");
    try {
      await action(new FormFields(new FormData(form)));
    } catch (error) {
      setStatus(status, (error as { userMessage?: string }).userMessage ?? friendlyError(error), "error");
    } finally {
      submit.disabled = false;
    }
  });
}

function setStatus(element: HTMLElement, message: string, kind: "info" | "error"): void {
  element.textContent = message;
  element.dataset.kind = kind;
}
