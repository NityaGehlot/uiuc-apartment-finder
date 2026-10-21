/** What we learned by opening one building's website. */
export type LinkVerdict =
  | { status: "ok" }
  /** The server said the page is missing or failing (404, 410, 500…). */
  | { status: "broken"; reason: string }
  /** The server said "OK" but the page itself says it doesn't exist, or the domain is parked/for sale. */
  | { status: "not-found-page"; reason: string }
  /** The link now lands on a different website; it may have moved, so a person should look. */
  | { status: "moved"; reason: string }
  /**
   * The site's security certificate is set up in a way browsers repair on their own but this checker
   * can't, so it has to be opened in a real browser to know.
   */
  | { status: "check-in-browser"; reason: string };

/** Certificate problems that browsers usually work around by fetching the missing certificate themselves. */
const BROWSER_FIXABLE_CERTIFICATE_ERRORS = new Set([
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT",
]);

/**
 * Whether a failed check is worth retrying: no page came back at all (address lookup failed, timed
 * out, connection dropped), which a brief internet hiccup on our side can cause. A page the server
 * actually answered (404, parked, login) is final.
 */
export function isRetryable(verdict: LinkVerdict, gotResponse: boolean): boolean {
  return verdict.status === "broken" && !gotResponse;
}

/** Classifies a request that failed before any page came back (no such domain, timeout, certificate). */
export function classifyFailure(errorCode: string | undefined, timedOut: boolean): LinkVerdict {
  if (timedOut) {
    return { status: "broken", reason: "timed out" };
  }
  if (errorCode && BROWSER_FIXABLE_CERTIFICATE_ERRORS.has(errorCode)) {
    return { status: "check-in-browser", reason: `incomplete security certificate (${errorCode})` };
  }
  if (errorCode === "ENOTFOUND") {
    return { status: "broken", reason: "the web address no longer exists" };
  }
  return { status: "broken", reason: `couldn't connect (${errorCode ?? "unknown error"})` };
}

/** Phrases that mean "this page doesn't exist" even when the server answers 200 OK. */
const NOT_FOUND_PHRASES = [
  /page (?:was )?not found/i,
  // "404" only as an error code ("404 - Not found", "Error 404"), never as a house number ("404 E Clark St").
  /(?:^|\s)404\s*(?:[-:|–—]\s*)?(?:error|not found|page)|error\s*404|^\s*404\s*$/i,
  /(?:page|site) (?:doesn['’]t|does not|no longer) exist/i,
  /no longer available/i,
  /this site can['’]t be reached/i,
];

/** Phrases on parked or expired domains, including the ad-page services that run them. */
const PARKED_PHRASES = [
  /domain (?:is )?for sale/i,
  /buy this domain/i,
  /this domain (?:has expired|is parked)/i,
  /parked (?:free|domain)/i,
  /parklogic|sedoparking|bodis\.com|parkingcrew|hugedomains|afternic/i,
];

/** A resident or owner sign-in page: not something a student can use. */
const LOGIN_PAGE = /\b(sign in|log in|login)\b/i;

/** Answers that usually mean "no automated visitors" rather than "this page is gone". */
const BLOCKED_STATUSES = new Set([403, 429]);

/**
 * Decides whether a building's link works, from what the server sent back. Only the page title and
 * main heading are checked for "not found" wording, so a normal page that mentions "404" in its
 * text (an address, a price) isn't flagged.
 */
export function classifyPage(requestedUrl: string, httpStatus: number, finalUrl: string, html: string): LinkVerdict {
  if (BLOCKED_STATUSES.has(httpStatus)) {
    return { status: "check-in-browser", reason: `site refused the automated check (HTTP ${httpStatus})` };
  }
  if (httpStatus >= 400) {
    return { status: "broken", reason: `HTTP ${httpStatus}` };
  }
  const headline = [matchText(html, /<title[^>]*>([\s\S]*?)<\/title>/i), matchText(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i)].join(" ");
  const notFound = NOT_FOUND_PHRASES.find((phrase) => phrase.test(headline));
  if (notFound) {
    return { status: "not-found-page", reason: `page says "${headline.trim().slice(0, 80)}"` };
  }
  if (LOGIN_PAGE.test(headline) || /\/login\b/i.test(finalUrl)) {
    return { status: "not-found-page", reason: "lands on a login page, not a public listing" };
  }
  if (PARKED_PHRASES.some((phrase) => phrase.test(html))) {
    return { status: "not-found-page", reason: "domain is parked or for sale" };
  }
  if (siteOf(finalUrl) !== siteOf(requestedUrl)) {
    return { status: "moved", reason: `now lands on ${finalUrl}` };
  }
  return { status: "ok" };
}

/** "https://www.liveseven07.com/x" -> "liveseven07.com", so www/no-www and paths don't count as moving. */
export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return url;
  }
}

function matchText(html: string, pattern: RegExp): string {
  const match = html.match(pattern);
  return match ? match[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") : "";
}
