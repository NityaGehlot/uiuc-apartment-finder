import { type BuildingWithDetails, buildingLink, formatRentRange, isWebLink } from "./apartmentBuilding.ts";
import { estimatedWalkingMinutes, MAIN_QUAD } from "./distance.ts";
import { type BuildingListing, formatLayout, formatPerBed, formatSquareFeet, rentPerBedRange } from "./listings.ts";
import type { BuildingActions } from "./mapView.ts";
import { averageWalkMinutes, type CampusClass, walksToClasses } from "./myClasses.ts";

/**
 * The popup for an apartment building: the important facts shown right on the map, a card that
 * opens the building's own website when clicked, its floor plans when a landlord page lists them,
 * a Save button, and a button to add it to the comparison table.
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
  rent.textContent = startingRent(building) ?? "Price not added yet";
  card.append(title, rent);

  const facts = document.createElement("ul");
  facts.className = "building-popup__facts";
  const classes = actions.myClasses();
  for (const fact of buildingFacts(building, classes.length > 0)) {
    const item = document.createElement("li");
    item.textContent = fact;
    facts.append(item);
  }
  card.append(facts);
  if (classes.length) {
    card.append(buildClassWalks(building, classes));
  }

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
  popup.append(card);
  if (building.listing) {
    popup.append(buildFloorPlans(building.listing));
  }
  popup.append(buttons);
  return popup;
}

/** "From $900/bed" from the landlord's floor plans, or the hand-entered range. */
function startingRent(building: BuildingWithDetails): string | null {
  const perBed = rentPerBedRange(building.listing);
  return perBed ? `From ${formatPerBed(perBed.min, null)}` : formatRentRange(building.details);
}

/** A table of the building's floor plans, with where and when the prices were read. */
function buildFloorPlans(listing: BuildingListing): HTMLElement {
  const section = document.createElement("div");
  section.className = "floor-plans";
  const table = document.createElement("table");
  // Most buildings lease every layout for the same term, so say it once instead of in every row.
  const terms = new Set(listing.floorPlans.map((plan) => plan.available));
  const sharedTerm = terms.size === 1 ? [...terms][0] : null;
  // Many pages don't list square feet; skip the column rather than fill it with dashes.
  const showSquareFeet = listing.floorPlans.some((plan) => plan.squareFeetMin !== null);
  const caption = document.createElement("caption");
  caption.textContent = sharedTerm ? `Floor plans · available ${sharedTerm}` : "Floor plans";
  const headings = document.createElement("tr");
  for (const heading of ["Layout", ...(showSquareFeet ? ["Sq ft"] : []), "Rent", ...(sharedTerm ? [] : ["Available"])]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = heading;
    headings.append(cell);
  }
  table.append(caption, headings);
  for (const plan of listing.floorPlans) {
    const row = document.createElement("tr");
    const values = [
      formatLayout(plan),
      ...(showSquareFeet ? [formatSquareFeet(plan)] : []),
      formatPerBed(plan.rentPerBedMin, plan.rentPerBedMax),
    ];
    for (const value of sharedTerm ? values : [...values, plan.available ?? "—"]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    table.append(row);
  }

  const source = document.createElement("p");
  source.className = "floor-plans__source";
  const link = document.createElement("a");
  link.textContent = `${listing.landlord} ↗`;
  if (isWebLink(listing.url)) {
    link.href = listing.url;
    link.target = "_blank";
    link.rel = "noopener";
  }
  source.append("From ", link, `, checked ${formatCheckedOn(listing.checkedOn)}. Prices change; confirm with the landlord.`);
  section.append(table, source);
  return section;
}

/** "2026-10-24" -> "Oct 24, 2026" (read as a calendar date, so time zones can't shift the day). */
function formatCheckedOn(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** "Avg walk to your classes: 11 min", then each class's walk, e.g. "CS 124 · Siebel Center…: 12 min". */
function buildClassWalks(building: BuildingWithDetails, classes: CampusClass[]): HTMLElement {
  const walks = document.createElement("ul");
  walks.className = "building-popup__walks";
  const average = document.createElement("li");
  const averageText = document.createElement("strong");
  averageText.textContent = `Avg walk to your classes: ${averageWalkMinutes(building, classes)} min`;
  average.append(averageText);
  walks.append(average);
  for (const { campusClass, minutes } of walksToClasses(building, classes)) {
    const item = document.createElement("li");
    item.textContent = `${campusClass.name} · ${campusClass.buildingName}: ${minutes} min`;
    walks.append(item);
  }
  return walks;
}

/**
 * The short facts listed under a building's name, skipping anything we don't know. The walk to the
 * Main Quad stands in for "campus" until the person adds their own classes.
 */
export function buildingFacts(building: BuildingWithDetails, hasClasses = false): string[] {
  const { details } = building;
  const floors = building.floors ? `${building.floors} floors` : null;
  const facts = [
    building.address || null,
    details.bedrooms ?? null,
    [building.landlord, floors].filter(Boolean).join(" · ") || null,
    hasClasses ? null : `About ${estimatedWalkingMinutes(building, MAIN_QUAD)} min walk to the Main Quad`,
    details.furnished ? `Furnished: ${details.furnished}` : null,
    details.utilities ? `Utilities: ${details.utilities}` : null,
    details.pets ? `Pets: ${details.pets}` : null,
    details.notes ?? null,
    details.checkedOn ? `Details checked ${details.checkedOn}` : null,
  ];
  return facts.filter((fact): fact is string => fact !== null);
}
