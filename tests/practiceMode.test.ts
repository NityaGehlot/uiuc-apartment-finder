import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connectAuthEmulator = vi.fn();
const connectFirestoreEmulator = vi.fn();
const initializeApp = vi.fn();
vi.mock("firebase/app", () => ({ initializeApp }));
vi.mock("firebase/auth", () => ({ getAuth: () => "auth", connectAuthEmulator }));
vi.mock("firebase/firestore", () => ({ getFirestore: () => "database", connectFirestoreEmulator }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());

describe("which Firebase project the app uses", () => {
  it("is the real one, untouched by practice settings, normally", async () => {
    await import("../src/firebaseConfig.ts");
    expect(initializeApp.mock.calls[0][0].projectId).toBe("uiuc-apartment-finder");
    expect(connectAuthEmulator).not.toHaveBeenCalled();
    expect(connectFirestoreEmulator).not.toHaveBeenCalled();
  });

  it("is a made-up one on this computer, with none of the real one's details, in practice mode", async () => {
    vi.stubEnv("VITE_PRACTICE", "yes");
    await import("../src/firebaseConfig.ts");
    // Firebase never connects a project whose name starts with "demo-" to its real servers.
    expect(initializeApp.mock.calls[0][0].projectId).toMatch(/^demo-/);
    expect(JSON.stringify(initializeApp.mock.calls[0][0])).not.toMatch(/uiuc-apartment-finder|AIza/);
    expect(connectAuthEmulator).toHaveBeenCalledWith("auth", expect.stringMatching(/^http:\/\/127\.0\.0\.1:/), expect.anything());
    expect(connectFirestoreEmulator).toHaveBeenCalledWith("database", "127.0.0.1", expect.any(Number));
  });
});
