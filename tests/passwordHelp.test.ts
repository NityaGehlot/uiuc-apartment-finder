// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addShowPasswordButtons, setUpPasswordReset } from "../src/passwordHelp.ts";

beforeEach(() => {
  document.body.innerHTML = `
    <form id="sign-in-form">
      <label>Email <input name="email" type="email" /></label>
      <label>Password <input name="password" type="password" /></label>
      <button type="button" id="forgot-password-button">Forgot password?</button>
      <p class="form-status"></p>
    </form>`;
});

const passwordInput = () => document.querySelector<HTMLInputElement>("input[name=password]")!;
const eyeButton = () => document.querySelector<HTMLButtonElement>(".show-password-button")!;

describe("addShowPasswordButtons", () => {
  it("puts an eye button right after each password box", () => {
    addShowPasswordButtons(document);
    expect(eyeButton()).not.toBeNull();
    expect(passwordInput().nextElementSibling).toBe(eyeButton());
  });

  it("shows the password on the first click and hides it again on the second", () => {
    addShowPasswordButtons(document);
    passwordInput().value = "correct-horse";
    expect(passwordInput().type).toBe("password");

    eyeButton().click();
    expect(passwordInput().type).toBe("text");
    expect(eyeButton().getAttribute("aria-pressed")).toBe("true");
    expect(eyeButton().getAttribute("aria-label")).toBe("Hide password");

    eyeButton().click();
    expect(passwordInput().type).toBe("password");
    expect(eyeButton().getAttribute("aria-label")).toBe("Show password");
    expect(passwordInput().value).toBe("correct-horse");
  });

  it("doesn't submit the form when the eye is clicked", () => {
    addShowPasswordButtons(document);
    expect(eyeButton().type).toBe("button");
  });
});

describe("setUpPasswordReset", () => {
  const form = () => document.querySelector<HTMLFormElement>("#sign-in-form")!;
  const forgotButton = () => document.querySelector<HTMLButtonElement>("#forgot-password-button")!;
  const status = () => form().querySelector<HTMLElement>(".form-status")!;
  const emailInput = () => form().querySelector<HTMLInputElement>("input[name=email]")!;

  it("asks for an email first instead of sending anything", async () => {
    const sendReset = vi.fn(async () => {});
    setUpPasswordReset(form(), forgotButton(), sendReset);
    forgotButton().click();
    await vi.waitFor(() => expect(status().textContent).toMatch(/Enter your email/));
    expect(sendReset).not.toHaveBeenCalled();
  });

  it("sends Firebase's reset email to the address typed in, and says to check the inbox", async () => {
    const sendReset = vi.fn(async () => {});
    setUpPasswordReset(form(), forgotButton(), sendReset);
    emailInput().value = "  nitya@illinois.edu ";
    forgotButton().click();
    await vi.waitFor(() => expect(status().textContent).toMatch(/Check your email/));
    expect(sendReset).toHaveBeenCalledWith("nitya@illinois.edu");
  });

  it("explains what went wrong when the email can't be sent", async () => {
    const sendReset = vi.fn(async () => {
      throw Object.assign(new Error("offline"), { code: "auth/network-request-failed" });
    });
    setUpPasswordReset(form(), forgotButton(), sendReset);
    emailInput().value = "nitya@illinois.edu";
    forgotButton().click();
    await vi.waitFor(() => expect(status().textContent).toMatch(/Couldn't reach the server/));
    expect(status().dataset.kind).toBe("error");
  });
});
