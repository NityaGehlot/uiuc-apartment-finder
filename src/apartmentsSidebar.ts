import { scrollBehavior } from "./motion.ts";

/** The Apartments side panel's tabs, as named on the body for the layout (style.css widens Compare). */
export type ApartmentsPanel = "search" | "saved" | "compare" | "add";

export interface ApartmentsSidebar {
  show(panel: ApartmentsPanel): void;
  /** Opens the tab holding this part of the page, and brings it into view. */
  reveal(element: Element): void;
}

/**
 * The Apartments screen's side panel (index.html): Search (what you're looking for and the map's
 * options), Saved, Compare, and Add, one at a time beside the map, as tabs that follow the usual
 * keyboard pattern (arrow keys, Home, End). A link to something inside a tab, like "add it yourself"
 * in the search box (#add-heading), opens that tab.
 */
export function setUpApartmentsSidebar(): ApartmentsSidebar {
  const sidebar = document.querySelector<HTMLElement>("#apartments-sidebar")!;
  const tabs = [...sidebar.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panelFor = (tab: HTMLButtonElement) => document.getElementById(tab.getAttribute("aria-controls")!)!;

  function select(chosen: HTMLButtonElement, focus = false): void {
    for (const tab of tabs) {
      const selected = tab === chosen;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panelFor(tab).hidden = !selected;
    }
    document.body.dataset.apartmentsPanel = chosen.dataset.panel;
    if (focus) {
      chosen.focus();
    }
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(tab);
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) {
        return;
      }
      event.preventDefault();
      select(tabs[(next + tabs.length) % tabs.length], true);
    });
  }

  function reveal(element: Element): void {
    const tab = tabs.find((each) => panelFor(each).contains(element));
    if (tab) {
      select(tab);
      element.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    }
  }

  window.addEventListener("hashchange", () => {
    const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target) {
      reveal(target);
    }
  });

  select(tabs[0]);
  return {
    show: (panel) => select(tabs.find((tab) => tab.dataset.panel === panel)!),
    reveal,
  };
}
