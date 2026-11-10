import { defineConfig } from "vitest/config";

/**
 * The Firebase emulator tests (tests/emulator/*.emulator.ts): the app's real database code against the
 * real firestore.rules, in a local copy of Firestore. `npm run test:firebase` starts the emulator and
 * runs these; plain `npm test` skips them, since their names don't end in .test.ts.
 */
export default defineConfig({
  test: {
    include: ["tests/emulator/**/*.emulator.ts"],
    // One shared database: run the files one after another so they don't clear each other's data.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
