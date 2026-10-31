import type { LatLng } from "./distance.ts";
import { closestPlaces, loadChosenCategories, type NearbyPlace, PLACE_CATEGORIES, type PlaceCategory, saveChosenCategories } from "./nearbyPlaces.ts";

/** The "Nearby" part of the details panel: the closest of each kind of place, and choices for which kinds to show. */
export function buildNearbySection(from: LatLng, places: NearbyPlace[], onMarked: (marked: NearbyPlace[]) => void): HTMLElement {
  const section = document.createElement("section");
  section.className = "nearby";
  const heading = document.createElement("h4");
  heading.textContent = "Nearby";
  const list = document.createElement("ul");
  list.className = "nearby__list";

  let chosen = loadChosenCategories();

  function showPlaces(): void {
    const closest = closestPlaces(from, places, chosen);
    onMarked(closest.map(({ place }) => place));
    list.replaceChildren(
      ...closest.map(({ label, name, minutes }) => {
        const item = document.createElement("li");
        const kind = document.createElement("span");
        kind.className = "nearby__kind";
        kind.textContent = label;
        const place = document.createElement("span");
        place.textContent = name;
        const walk = document.createElement("span");
        walk.className = "nearby__walk";
        walk.textContent = `${minutes} min`;
        item.append(kind, place, walk);
        return item;
      }),
    );
    if (closest.length === 0) {
      const empty = document.createElement("li");
      empty.className = "nearby__empty";
      empty.textContent = "Choose what you'd like to see below.";
      list.append(empty);
    }
  }

  const choices = document.createElement("fieldset");
  choices.className = "nearby__choices";
  const legend = document.createElement("legend");
  legend.textContent = "Show me";
  choices.append(legend);
  for (const category of PLACE_CATEGORIES) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = chosen.includes(category.id);
    box.addEventListener("change", () => {
      const others: PlaceCategory[] = chosen.filter((id) => id !== category.id);
      chosen = box.checked ? [...others, category.id] : others;
      saveChosenCategories(chosen);
      showPlaces();
    });
    label.append(box, category.label);
    choices.append(label);
  }

  showPlaces();
  section.append(heading, list, choices);
  return section;
}
