/**
 * A small robots.txt reader: may a general visitor ("User-agent: *") fetch this path?
 * Follows the usual rule that the longest matching Allow/Disallow line wins, and supports
 * "*" wildcards and a trailing "$" (end of path).
 */
export function robotsAllows(robotsTxt: string, path: string): boolean {
  let inGeneralGroup = false;
  let best = { length: -1, allow: true };
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    const separator = line.indexOf(":");
    if (separator < 0) {
      continue;
    }
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (field === "user-agent") {
      inGeneralGroup = value === "*";
    } else if (inGeneralGroup && (field === "allow" || field === "disallow") && value) {
      if (ruleMatches(value, path) && value.length > best.length) {
        best = { length: value.length, allow: field === "allow" };
      }
    }
  }
  return best.allow;
}

function ruleMatches(rule: string, path: string): boolean {
  const anchored = rule.endsWith("$");
  const pattern = (anchored ? rule.slice(0, -1) : rule)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${pattern}${anchored ? "$" : ""}`).test(path);
}
