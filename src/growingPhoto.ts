import { prefersLessMotion } from "./motion.ts";

const DURATION_MS = 480;
/** How long to wait for the apartment's panel, and then for its own photo to load. */
const PANEL_WAIT_MS = 1500;
const PHOTO_WAIT_MS = 2500;

const glide = (progress: number) => 1 - (1 - progress) ** 4;
const between = (from: number, to: number, progress: number) => from + (to - from) * progress;

let stopLast: () => void = () => {};

/**
 * Flies a copy of a card's photo to where that apartment's panel shows it, so it looks like the card
 * opens up. Call it before opening the panel. It never gets in the way of clicks.
 */
export function growPhoto(photo: HTMLImageElement | null, options = { reducedMotion: prefersLessMotion() }): void {
  stopLast();
  if (!photo?.complete || !photo.naturalWidth || options.reducedMotion) {
    return;
  }
  const from = photo.getBoundingClientRect();
  const copy = document.createElement("img");
  copy.className = "growing-photo";
  copy.src = photo.currentSrc || photo.src;
  copy.alt = "";
  copy.setAttribute("aria-hidden", "true");
  copy.style.objectPosition = getComputedStyle(photo).objectPosition;
  const moveTo = (left: number, top: number, width: number, height: number) =>
    Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  moveTo(from.left, from.top, from.width, from.height);
  document.body.append(copy);

  /** The panel's own photo, hidden while the copy flies to it; a redraw can replace it. */
  let hidden: HTMLImageElement | null = null;
  let frame = 0;
  const opened = performance.now();
  let started: number | null = null;

  const stop = () => {
    cancelAnimationFrame(frame);
    copy.remove();
    hidden?.style.removeProperty("opacity");
    stopLast = () => {};
  };
  stopLast = stop;

  const step = () => {
    const now = performance.now();
    const target = [...document.querySelectorAll<HTMLImageElement>("#details-content .building-details__photo img")].find((image) => image.alt === photo.alt);
    if (!target) {
      // Not open yet, or closed partway.
      if (started !== null || now - opened > PANEL_WAIT_MS) {
        stop();
        return;
      }
    } else {
      started ??= now;
      if (target !== hidden) {
        hidden?.style.removeProperty("opacity");
        hidden = target;
        target.style.opacity = "0";
      }
      const progress = Math.min(1, (now - started) / DURATION_MS);
      const eased = glide(progress);
      // The frame around the photo, since the photo itself zooms a little as the panel opens.
      const to = target.closest("figure")!.getBoundingClientRect();
      // On a phone the page is still scrolling up to the panel, so wait for it just under the app's top bar.
      const highest = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const top = Math.max(to.top, highest);
      const hasArrived = top - to.top < 1;
      moveTo(between(from.left, to.left, eased), between(from.top, top, eased), between(from.width, to.width, eased), between(from.height, target.offsetHeight, eased));
      const isReady = target.complete && target.naturalWidth > 0;
      if (progress === 1 && ((isReady && hasArrived) || now - started > PHOTO_WAIT_MS)) {
        stop();
        return;
      }
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
