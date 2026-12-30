/**
 * Two made-up people use the real app in two browsers at once: accounts, saved things, a roommate
 * group, votes, and chat. Run with `npm run test:two-users`, which first starts a practice copy of
 * Firebase on this computer; the real accounts and data are never reached. It runs once at laptop size
 * and once at phone size, side by side, and saves what each person saw if something fails.
 */
import { randomBytes } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import { type Browser, type BrowserContextOptions, chromium } from "playwright";
import { createServer } from "vite";
import { JOURNEYS } from "./journeys.ts";
import { Person } from "./person.ts";

const SCREENSHOTS = "two-users-screenshots";
const SIZES: { name: string; device: BrowserContextOptions }[] = [
  { name: "laptop", device: { viewport: { width: 1280, height: 800 } } },
  { name: "phone", device: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
];

/** Runs every journey at one size; returns the lines to print and whether all passed. */
async function runAtSize(browser: Browser, appAddress: string, { name: size, device }: (typeof SIZES)[number]): Promise<{ lines: string[]; passed: boolean }> {
  const lines = [`\nAt ${size} size:`];
  // Made up for this run, and gone with the practice copy when it ends.
  const password = randomBytes(12).toString("hex");
  const people: Person[] = [];
  const open = async (username: string) => {
    const person = await Person.open(browser, appAddress, username, password, { ...device, reducedMotion: "reduce" });
    people.push(person);
    return person;
  };
  let passed = true;
  const alex = await open(`alex_${size}`);
  const sam = await open(`sam_${size}`);
  for (const journey of JOURNEYS) {
    if (!passed) {
      lines.push(`  – ${journey.name} (not run, since the one before it failed)`);
      continue;
    }
    try {
      await journey.run({ alex, sam, openFreshBrowser: (person) => open(person.username) });
      const problems = people.flatMap((person) => person.problems);
      if (problems.length) {
        throw new Error(problems.join("\n"));
      }
      lines.push(`  ✓ ${journey.name}`);
    } catch (error) {
      passed = false;
      lines.push(`  ✗ ${journey.name}`, ...(error as Error).message.split("\n").slice(0, 8).map((line) => `      ${line}`));
      await mkdir(SCREENSHOTS, { recursive: true });
      for (const [index, person] of people.entries()) {
        const file = `${SCREENSHOTS}/${size}-${index + 1}-${person.username}.png`;
        await person.page.screenshot({ path: file });
        lines.push(`      What ${person.username} saw: ${file}`);
      }
    }
  }
  await Promise.all(people.map((person) => person.context.close()));
  return { lines, passed };
}

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("The practice copy of Firebase isn't running. Use: npm run test:two-users");
}
process.env.VITE_PRACTICE = "yes";
await rm(SCREENSHOTS, { recursive: true, force: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 5199, hmr: false }, logLevel: "error" });
await server.listen();
// The Google Chrome already on this computer, in an empty profile of its own.
const browser = await chromium.launch({ channel: "chrome" });
let allPassed = false;
try {
  const appAddress = `http://127.0.0.1:${server.config.server.port}/`;
  const results = await Promise.all(SIZES.map((size) => runAtSize(browser, appAddress, size)));
  console.log(results.flatMap((result) => result.lines).join("\n"));
  allPassed = results.every((result) => result.passed);
  console.log(allPassed ? "\nEverything worked for both people." : "\nSomething didn't work; see the ✗ above.");
} finally {
  await browser.close();
  await server.close();
}
process.exit(allPassed ? 0 : 1);
