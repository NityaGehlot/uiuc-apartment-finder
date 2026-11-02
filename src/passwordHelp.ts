import { friendlyError } from "./accounts.ts";

const EYE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>';

/** Adds an eye button at the right end of every password box, which shows or hides what was typed. */
export function addShowPasswordButtons(root: ParentNode): void {
  for (const input of root.querySelectorAll<HTMLInputElement>("input[type=password]")) {
    const field = document.createElement("span");
    field.className = "password-field";
    input.replaceWith(field);

    const button = document.createElement("button");
    button.type = "button"; // A plain button, so clicking it doesn't submit the form.
    button.className = "show-password-button";
    const showAs = (visible: boolean) => {
      input.type = visible ? "text" : "password";
      button.innerHTML = visible ? EYE_OFF_ICON : EYE_ICON;
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
    };
    button.addEventListener("click", () => showAs(input.type === "password"));
    showAs(false);
    field.append(input, button);
  }
}

/**
 * The sign-in form's "Forgot password?" button: emails a reset link to the address typed in. The link
 * opens Firebase's own page, where the person chooses a new password; getting the email proves it's them.
 */
export function setUpPasswordReset(form: HTMLFormElement, forgotButton: HTMLButtonElement, sendReset: (email: string) => Promise<void>): void {
  const status = form.querySelector<HTMLElement>(".form-status")!;
  const emailInput = form.querySelector<HTMLInputElement>("input[name=email]")!;
  const show = (message: string, kind: "info" | "error") => {
    status.textContent = message;
    status.dataset.kind = kind;
  };
  forgotButton.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    if (!email) {
      show("Enter your email above first, then click Forgot password? again.", "error");
      emailInput.focus();
      return;
    }
    forgotButton.disabled = true;
    show("Sending a reset link…", "info");
    try {
      await sendReset(email);
      // Firebase doesn't say whether an account exists for an email, so neither do we.
      show(`Check your email: if ${email} has an account here, a link to choose a new password is on its way. If you signed up with Google, use Continue with Google instead.`, "info");
    } catch (error) {
      show(friendlyError(error), "error");
    } finally {
      forgotButton.disabled = false;
    }
  });
}
