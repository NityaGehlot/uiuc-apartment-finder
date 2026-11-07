/**
 * The app's two screens: Apartments (search, map, needs, saved, Compare, Add) and My classes (finding
 * and adding classes, beside the same map showing just your classes and saved apartments). Each part
 * of the page says which screens it's on with data-screens="apartments classes"; parts without it are
 * on both. The address ends in #classes on My classes, so Back and shared links open the right screen.
 */
export type Screen = "apartments" | "classes";

export function screenFromHash(hash: string): Screen {
  return hash === "#classes" ? "classes" : "apartments";
}

let screen: Screen = "apartments";
const listeners: ((screen: Screen) => void)[] = [];

export function currentScreen(): Screen {
  return screen;
}

/** Called after the screen changes, e.g. so the map can resize to its new space. */
export function onScreenChange(listener: (screen: Screen) => void): void {
  listeners.push(listener);
}

/** Switches screens, adding it to the browser's history so Back returns to the screen before. */
export function showScreen(next: Screen): void {
  if (location.hash !== `#${next}` && !(next === "apartments" && location.hash === "")) {
    history.pushState(null, "", `#${next}`);
  }
  apply(next);
}

function apply(next: Screen): void {
  const changed = next !== screen;
  screen = next;
  document.body.dataset.screen = next;
  for (const part of document.querySelectorAll<HTMLElement>("[data-screens]")) {
    part.classList.toggle("off-screen", !part.dataset.screens!.split(" ").includes(next));
  }
  for (const tab of document.querySelectorAll<HTMLAnchorElement>("[data-screen-tab]")) {
    if (tab.dataset.screenTab === next) {
      tab.setAttribute("aria-current", "page");
    } else {
      tab.removeAttribute("aria-current");
    }
  }
  if (changed) {
    for (const listener of listeners) {
      listener(next);
    }
  }
}

/** Shows the screen the address asks for, and follows the tabs and the Back button. */
export function setUpScreens(): void {
  listeners.length = 0;
  screen = screenFromHash(location.hash);
  apply(screen);
  for (const tab of document.querySelectorAll<HTMLAnchorElement>("[data-screen-tab]")) {
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      showScreen(tab.dataset.screenTab as Screen);
      window.scrollTo({ top: 0 });
    });
  }
  window.addEventListener("hashchange", () => apply(screenFromHash(location.hash)));
}
