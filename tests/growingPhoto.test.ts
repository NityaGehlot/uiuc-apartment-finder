// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { growPhoto } from "../src/growingPhoto.ts";

const flying = () => document.querySelector<HTMLImageElement>(".growing-photo");
const panelPhoto = () => document.querySelector<HTMLImageElement>("#details-content img")!;
const place = (element: Element, left: number, top: number, width: number, height: number) => (element.getBoundingClientRect = () => new DOMRect(left, top, width, height));

/** A card's photo that has loaded, with the apartment's panel (and its photo) opening beside it. */
function cardPhoto({ loaded = true, panelAlt = "Street-level photo of Hub" } = {}): HTMLImageElement {
  document.body.innerHTML = `<img id="card" src="https://example.com/a.jpg" alt="Street-level photo of Hub">
    <div id="details-content"><figure class="building-details__photo"><img src="https://example.com/a.jpg" alt="${panelAlt}"></figure></div>`;
  const photo = document.querySelector<HTMLImageElement>("#card")!;
  for (const image of [photo, panelPhoto()]) {
    Object.defineProperty(image, "complete", { value: loaded });
    Object.defineProperty(image, "naturalWidth", { value: loaded ? 640 : 0 });
  }
  place(photo, 10, 20, 100, 50);
  place(document.querySelector(".building-details__photo")!, 500, 100, 320, 180);
  Object.defineProperty(panelPhoto(), "offsetHeight", { value: 180 });
  return photo;
}

beforeEach(() => void vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] }));
afterEach(() => {
  vi.advanceTimersByTime(5000);
  vi.useRealTimers();
});

describe("a card's photo growing into the panel", () => {
  it("starts where the card's photo is, ends where the panel's is, then hands over", () => {
    growPhoto(cardPhoto(), { reducedMotion: false });
    expect(flying()!.style.width).toBe("100px");
    vi.advanceTimersByTime(200);
    expect(parseFloat(flying()!.style.width)).toBeGreaterThan(100);
    expect(panelPhoto().style.opacity).toBe("0");
    vi.advanceTimersByTime(1000);
    expect(flying()).toBeNull();
    expect(panelPhoto().style.opacity).toBe("");
  });

  it("doesn't play with reduce motion on, or before the photo has loaded", () => {
    growPhoto(cardPhoto(), { reducedMotion: true });
    expect(flying()).toBeNull();
    growPhoto(cardPhoto({ loaded: false }), { reducedMotion: false });
    expect(flying()).toBeNull();
  });

  it("goes away if that apartment's panel never opens", () => {
    growPhoto(cardPhoto({ panelAlt: "Street-level photo of Seven07" }), { reducedMotion: false });
    vi.advanceTimersByTime(3000);
    expect(flying()).toBeNull();
    expect(panelPhoto().style.opacity).toBe("");
  });

  it("stays on screen while a phone scrolls up to the panel, and waits for it to arrive", () => {
    growPhoto(cardPhoto(), { reducedMotion: false });
    const figure = document.querySelector(".building-details__photo")!;
    place(figure, 500, -2000, 320, 180);
    vi.advanceTimersByTime(700);
    expect(parseFloat(flying()!.style.top)).toBeGreaterThanOrEqual(0);
    place(figure, 500, 100, 320, 180);
    vi.advanceTimersByTime(50);
    expect(flying()).toBeNull();
  });

  it("only flies one photo at a time", () => {
    growPhoto(cardPhoto(), { reducedMotion: false });
    vi.advanceTimersByTime(50);
    growPhoto(document.querySelector<HTMLImageElement>("#card")!, { reducedMotion: false });
    expect(document.querySelectorAll(".growing-photo")).toHaveLength(1);
  });
});
