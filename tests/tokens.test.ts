import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const tokensCss = readFileSync("src/tokens.css", "utf8");
const styleCss = readFileSync("src/style.css", "utf8");

/** Each token's value, following var(--other) references. */
function tokens(): Map<string, string> {
  const values = new Map([...tokensCss.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
  const resolve = (value: string): string => value.replace(/var\((--[\w-]+)\)/g, (_match, name: string) => resolve(values.get(name) ?? ""));
  return new Map([...values].map(([name, value]) => [name, resolve(value)]));
}

/** WCAG 2 contrast ratio between two #rrggbb colors. */
function contrast(first: string, second: string): number {
  const luminance = (hex: string) => {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("the palette", () => {
  const color = tokens();
  const pairs: [text: string, background: string][] = [
    ["--color-text", "--color-surface"],
    ["--color-text", "--color-background"],
    ["--color-text-secondary", "--color-surface"],
    ["--color-text-secondary", "--color-background"],
    ["--color-text-tertiary", "--color-surface"],
    ["--color-link", "--color-surface"],
    ["--color-on-orange", "--orange-500"],
    ["--orange-600", "--color-surface"],
    ["--color-success", "--color-success-bg"],
    ["--color-warning", "--color-warning-bg"],
    ["--color-error", "--color-error-bg"],
    ["--color-text", "--orange-100"],
  ];

  it.each(pairs)("%s on %s is easy to read (at least 4.5:1)", (text, background) => {
    expect(contrast(color.get(text)!, color.get(background)!)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the input borders visible (at least 3:1)", () => {
    expect(contrast(color.get("--color-border-input")!, color.get("--color-surface")!)).toBeGreaterThanOrEqual(3);
  });

  it("uses Illini Blue and Illini Orange", () => {
    expect(color.get("--illini-blue")).toBe("#13294b");
    expect(color.get("--illini-orange")).toBe("#ff5f05");
  });
});

it("never puts white text on orange, which is too faint to read", () => {
  const rules = [...styleCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => /background(-color)?:\s*var\(--(illini-orange|orange-500)\)/.test(body));
  const white = rules.filter(([, , body]) => /(^|[^-])color:\s*(white|#fff\b|#ffffff)/i.test(body)).map(([, selector]) => selector.trim());
  expect(white).toEqual([]);
});

it("turns motion down for people who ask their computer for less of it", () => {
  expect(tokensCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition-duration: 1ms/);
  expect(styleCss).toMatch(/@import "\.\/tokens\.css";/);
});
