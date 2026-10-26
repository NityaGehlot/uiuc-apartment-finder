import { describe, expect, it } from "vitest";
import { friendlyError, listLoadError, type SignUpInput, usernameKey, validateProfile, validateSignUp } from "../src/accounts.ts";

const valid: SignUpInput = { name: "Nitya Gehlot", username: "NityaG", email: "nitya@illinois.edu", password: "correct-horse" };

describe("validateSignUp", () => {
  it("accepts a complete form", () => {
    expect(validateSignUp(valid)).toBeNull();
  });

  it("requires a name and a valid email", () => {
    expect(validateSignUp({ ...valid, name: "  " })).toBe("Enter your name.");
    expect(validateSignUp({ ...valid, email: "nitya@illinois" })).toBe("Enter a valid email address.");
  });

  it("only allows 3–20 letters, numbers, and underscores in usernames", () => {
    for (const username of ["ab", "has space", "way_too_long_username_here", "emoji😀"]) {
      expect(validateSignUp({ ...valid, username })).toMatch(/Usernames are 3–20 characters/);
    }
    expect(validateSignUp({ ...valid, username: "illini_fan_2027" })).toBeNull();
  });

  it("requires passwords of at least 8 characters", () => {
    expect(validateSignUp({ ...valid, password: "short" })).toMatch(/at least 8 characters/);
  });
});

describe("validateProfile", () => {
  it("checks the name and username a Google user enters, without needing a password", () => {
    expect(validateProfile("Nitya Gehlot", "NityaG")).toBeNull();
    expect(validateProfile("", "NityaG")).toBe("Enter your name.");
    expect(validateProfile("Nitya", "x")).toMatch(/Usernames are 3–20 characters/);
  });
});

describe("usernameKey", () => {
  it("ignores capitals and spaces around the name, so NityaG and nityag can't both exist", () => {
    expect(usernameKey(" NityaG ")).toBe(usernameKey("nityag"));
  });
});

describe("friendlyError", () => {
  it("explains common Firebase errors in plain words", () => {
    expect(friendlyError({ code: "auth/email-already-in-use" })).toMatch(/already exists/);
    expect(friendlyError({ code: "auth/invalid-credential" })).toMatch(/don't match an account/);
    expect(friendlyError({ code: "username-taken" })).toMatch(/taken/);
    expect(friendlyError({ code: "auth/popup-blocked" })).toMatch(/Allow pop-ups/);
  });

  it("falls back to a general message for anything unexpected", () => {
    expect(friendlyError(new Error("boom"))).toBe("Something went wrong. Please try again.");
  });
});

describe("listLoadError", () => {
  it("tells a security-rules problem apart from a connection problem, naming the list", () => {
    expect(listLoadError("permission-denied", "classes")).toMatch(/Your classes are blocked by the database's security rules/);
    expect(listLoadError("unavailable", "classes")).toMatch(/internet connection/);
    expect(listLoadError(undefined, "saved apartments")).toBe("Couldn't load your saved apartments. Reload the page to try again.");
  });
});
