import { type BuildingWithDetails, buildingLink, formatRentRange } from "./apartmentBuilding.ts";
import { estimatedWalkingMinutes, MAIN_QUAD } from "./distance.ts";
import type { BuildingActions } from "./mapView.ts";

/**
 * The popup for an apartment building: the important facts shown right on the map, a card that
 * opens the building's own website when clicked, a Save button, and a button to add it to the
 * comparison table.
 */
export function buildBuildingPopup(building: BuildingWithDetails, actions: BuildingActions): HTMLElement {
  const popup = document.createElement("div");
  popup.className = "building-popup";

  const link = buildingLink(building);
  const card = document.createElement("a");
  card.className = "apartment-popup apartment-popup--link";
  card.href = link.url;
  card.target = "_blank";
  card.rel = "noopener";

  const title = document.createElement("strong");
  title.textContent = building.name;
  const rent = document.createElement("div");
  rent.className = "apartment-popup__rent";
  rent.textContent = formatRentRange(building.details) ?? "Price not added yet";
  card.append(title, rent);

  const facts = document.createElement("ul");
  facts.className = "building-popup__facts";
  for (const fact of buildingFacts(building)) {
    const item = document.createElement("li");
    item.textContent = fact;
    facts.append(item);
  }
  card.append(facts);

  const hint = document.createElement("span");
  hint.className = "apartment-popup__hint";
  hint.textContent = link.label;
  card.append(hint);

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "building-popup__save";
  const showSaved = (saved: boolean) => {
    saveButton.textContent = saved ? "★ Saved" : "☆ Save";
    saveButton.setAttribute("aria-pressed", String(saved));
  };
  showSaved(actions.isSaved(building.id));
  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    try {
      showSaved(await actions.onToggleSave(building));
    } finally {
      saveButton.disabled = false;
    }
  });

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "building-popup__add";
  addButton.textContent = "Add to my comparison";
  addButton.addEventListener("click", () => actions.onAddToComparison(building));

  const buttons = document.createElement("div");
  buttons.className = "building-popup__buttons";
  buttons.append(saveButton, addButton);
  popup.append(card, buttons);
  return popup;
}

/** The short facts listed under a building's name, skipping anything we don't know. */
export function buildingFacts(building: BuildingWithDetails): string[] {
  const { details } = building;
  const floors = building.floors ? `${building.floors} floors` : null;
  const facts = [
    building.address || null,
    details.bedrooms ?? null,
    [building.landlord, floors].filter(Boolean).join(" · ") || null,
    `About ${estimatedWalkingMinutes(building, MAIN_QUAD)} min walk to the Main Quad`,
    details.furnished ? `Furnished: ${details.furnished}` : null,
    details.utilities ? `Utilities: ${details.utilities}` : null,
    details.pets ? `Pets: ${details.pets}` : null,
    details.notes ?? null,
    details.checkedOn ? `Details checked ${details.checkedOn}` : null,
  ];
  return facts.filter((fact): fact is string => fact !== null);
}
