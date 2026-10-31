/**
 * Sets up the monthly floor-plan refresh on this Mac, using macOS's scheduler (launchd). On the 1st
 * of each month at 9 a.m. it runs scripts/refreshListings.sh; if the Mac is asleep then, it runs when
 * the Mac wakes. A Mac that's shut down skips that month.
 * Run with: npm run schedule-listings            (turn it on)
 *           npm run schedule-listings -- --remove  (turn it off)
 * What happened is logged to ~/Library/Logs/uiuc-apartment-finder-listings.log.
 */
import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";

const LABEL = "edu.illinois.cs124.apartment-finder.refresh-listings";
const plistPath = join(homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
const logPath = join(homedir(), "Library", "Logs", "uiuc-apartment-finder-listings.log");
const launchdDomain = `gui/${userInfo().uid}`;

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Turns the job off if it's on; launchctl complains when it isn't, which is fine here. */
function unload(): void {
  try {
    execFileSync("launchctl", ["bootout", `${launchdDomain}/${LABEL}`], { stdio: "ignore" });
  } catch {
    // It wasn't loaded.
  }
}

/** launchd starts with almost no PATH, so give it the folders holding node, git, and gh right now. */
function toolFolders(): string {
  const gitFolder = dirname(execFileSync("which", ["git"], { encoding: "utf8" }).trim());
  const ghFolder = dirname(execFileSync("which", ["gh"], { encoding: "utf8" }).trim());
  return [...new Set([dirname(process.execPath), gitFolder, ghFolder, "/usr/bin", "/bin"])].join(":");
}

function buildPlist(): string {
  const script = resolve("scripts/refreshListings.sh");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>${escapeXml(script)}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${escapeXml(toolFolders())}</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Day</key>
    <integer>1</integer>
    <key>Hour</key>
    <integer>9</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>${escapeXml(logPath)}</string>
  <key>StandardErrorPath</key>
  <string>${escapeXml(logPath)}</string>
</dict>
</plist>
`;
}

unload();
if (process.argv.includes("--remove")) {
  await rm(plistPath, { force: true });
  console.log("The monthly refresh is off.");
} else {
  await mkdir(dirname(plistPath), { recursive: true });
  await writeFile(plistPath, buildPlist());
  execFileSync("launchctl", ["bootstrap", launchdDomain, plistPath]);
  console.log(`The monthly refresh is on: the 1st of each month at 9 a.m. Log: ${logPath}`);
}
