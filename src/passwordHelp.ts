import { friendlyError } from "./accounts.ts";
import { icon } from "./icons.ts";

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
      button.replaceChildren(icon(visible ? "eye-off" : "eye"));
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
