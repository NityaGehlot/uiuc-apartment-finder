/** Whether to skip animations: turned off in Settings (src/appSettings.ts), or on the person's device. */
export function prefersLessMotion(): boolean {
  return document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** For scrollIntoView: glide there, or jump when the person wants less motion. */
export function scrollBehavior(): ScrollBehavior {
  return prefersLessMotion() ? "auto" : "smooth";
}
