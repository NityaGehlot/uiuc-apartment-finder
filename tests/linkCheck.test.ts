import { describe, expect, it } from "vitest";
import { classifyFailure, classifyPage, siteOf } from "../scripts/linkCheck.ts";

const page = (title: string, body = "") => `<html><head><title>${title}</title></head><body><h1>${title}</h1>${body}</body></html>`;
const url = "https://liveseven07.com/";

describe("classifyPage", () => {
  it("accepts a normal page, even one that mentions 404 in its text", () => {
    expect(classifyPage(url, 200, url, page("Seven07 | Student Apartments", "<p>Unit 404 is available</p>"))).toEqual({ status: "ok" });
  });

  it("flags missing pages, whether the server says 404 or the page says it", () => {
    expect(classifyPage(url, 404, url, "")).toEqual({ status: "broken", reason: "HTTP 404" });
    expect(classifyPage(url, 200, url, page("404 - Not found")).status).toBe("not-found-page");
    expect(classifyPage(url, 200, url, page("Page Not Found | Example")).status).toBe("not-found-page");
  });

  it("flags parked domains, including ad pages from parking services", () => {
    expect(classifyPage(url, 200, url, page("Example", "This domain is for sale!")).status).toBe("not-found-page");
    expect(classifyPage(url, 200, url, page("Redirecting...", "© 2026 ParkLogic.com. All rights reserved.")).status).toBe("not-found-page");
  });

  it("treats a redirect to a resident login page as a dead link", () => {
    const portal = "https://jsjmanagement.managebuilding.com/Resident/public/rentals/58441";
    expect(classifyPage(portal, 200, "https://jsjmanagement.managebuilding.com/Resident/portal/login", page("Sign in - Resident Center")).status).toBe(
      "not-found-page",
    );
  });

  it("asks for a browser check when a site refuses automated visitors instead of calling it broken", () => {
    expect(classifyPage(url, 403, url, "").status).toBe("check-in-browser");
    expect(classifyPage(url, 429, url, "").status).toBe("check-in-browser");
  });

  it("notices when a link now lands on a different website, but not for www or a different page", () => {
    expect(classifyPage("http://www.illinitower.net/", 200, "https://www.illinitoweruiuc.com/", page("Illini Tower")).status).toBe("moved");
    expect(classifyPage("https://liveseven07.com", 200, "https://www.liveseven07.com/floorplans", page("Seven07")).status).toBe("ok");
  });
});

describe("classifyFailure", () => {
  it("treats a missing domain or timeout as broken, and certificate quirks as needing a browser", () => {
    expect(classifyFailure("ENOTFOUND", false)).toEqual({ status: "broken", reason: "the web address no longer exists" });
    expect(classifyFailure(undefined, true).status).toBe("broken");
    expect(classifyFailure("UNABLE_TO_GET_ISSUER_CERT_LOCALLY", false).status).toBe("check-in-browser");
  });
});

describe("siteOf", () => {
  it("ignores www and paths", () => {
    expect(siteOf("https://www.Example.com/a/b")).toBe("example.com");
  });
});
