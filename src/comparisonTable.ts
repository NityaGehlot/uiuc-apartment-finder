import { type Apartment, MANUAL_SOURCE, rentPerPerson } from "./apartment.ts";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { type ApartmentNeeds, hasNeeds, NO_NEEDS } from "./apartmentNeeds.ts";
import { MAIN_QUAD, metersToMiles, straightLineMeters } from "./distance.ts";
import { formatBedrooms, formatDollars } from "./format.ts";
import { averageWalkMinutes, type CampusClass } from "./myClasses.ts";
import { formatAverageWalk, formatWalk, walkInfo, walkingMinutes } from "./walkTimes.ts";
import { bestFitId, checkNeeds, type ComparedPlace, describeSetAside, rankByFit, setAsideNeeds } from "./needsFit.ts";
import { LEASED } from "./savedBuildings.ts";
import { buildTrueCost, trueCostOfApartment } from "./trueCost.ts";
import { icon } from "./icons.ts";

/** One thing apartments are compared on: a row in the table, and a choice in the Sort by menu. */
interface Feature {
  label: string;
  /** The value used for sorting; null sorts last. `classes` are the signed-in person's classes. */
  sortValue: (apartment: Apartment, classes: CampusClass[]) => number | string | null;
  render: (apartment: Apartment, classes: CampusClass[]) => string;
  /** Something to show instead of the plain text, like a breakdown that opens. */
  element?: (apartment: Apartment) => HTMLElement | null;
  /**
   * Whether less or more is better, for the Best marker. Left out where it's a matter of taste, or
   * where numbers aren't comparable (square feet depend on the bedrooms, listed rents on the lease).
   */
  best?: "lowest" | "highest";
}

const NAME: Feature = { label: "Apartment", sortValue: (a) => a.title.toLowerCase(), render: (a) => a.title };

/** The table's rows, most useful for deciding first. */
const FEATURES: Feature[] = [
  // Whole dollars, as shown, so two rents that look the same tie for Best.
  { label: "Rent / person", sortValue: (a) => wholeDollars(rentPerPerson(a)), render: (a) => formatDollars(rentPerPerson(a)), best: "lowest" },
  {
    label: "True monthly / person",
    sortValue: (a) => wholeDollars(trueCostOfApartment(a)?.total ?? null),
    render: (a) => formatDollars(trueCostOfApartment(a)?.total ?? null),
    element: (a) => {
      const cost = trueCostOfApartment(a);
      return cost && buildTrueCost(cost, null);
    },
    best: "lowest",
  },
  {
    label: "Listed rent",
    sortValue: (a) => a.monthlyRent,
    render: (a) => a.labels?.listedRent ?? (a.monthlyRent === null ? "—" : `${formatDollars(a.monthlyRent)} ${a.rentIsPerPerson ? "per person" : "whole unit"}`),
  },
  {
    label: "Walk to Quad",
    sortValue: (a) => walkingMinutes(a, MAIN_QUAD),
    render: (a) => {
      const walk = walkInfo(a, MAIN_QUAD);
      // The route's own length when it's known; the straight-line distance alongside an estimate.
      return `${formatWalk(a, MAIN_QUAD)} (${metersToMiles(walk.meters ?? straightLineMeters(a, MAIN_QUAD)).toFixed(1)} mi)`;
    },
    best: "lowest",
  },
  {
    label: "Avg walk to classes",
    sortValue: (a, classes) => averageWalkMinutes(a, classes),
    render: (a, classes) => formatAverageWalk(a, classes) ?? "Add classes",
    best: "lowest",
  },
  { label: "Beds", sortValue: (a) => a.bedrooms, render: (a) => a.labels?.bedrooms ?? formatBedrooms(a.bedrooms) },
  { label: "Baths", sortValue: (a) => a.bathrooms, render: (a) => a.labels?.bathrooms ?? (a.bathrooms === null ? "—" : String(a.bathrooms)) },
  { label: "Sq ft", sortValue: (a) => a.squareFeet, render: (a) => a.labels?.squareFeet ?? (a.squareFeet === null ? "—" : a.squareFeet.toLocaleString()) },
  // How many amenities its landlord's page lists; unknown ones sort last.
  { label: "Amenities", sortValue: (a) => a.amenities?.length ?? null, render: (a) => a.amenities?.join(", ") || "—", best: "highest" },
  { label: "Available", sortValue: (a) => a.available, render: (a) => a.available || "—" },
  { label: "Pets", sortValue: (a) => a.petPolicy, render: (a) => a.petPolicy || "—" },
  { label: "Address", sortValue: (a) => a.address.toLowerCase(), render: (a) => a.address },
  { label: "Source", sortValue: (a) => a.source, render: (a) => a.source },
];

/** What the Sort by menu can order apartments by. */
const SORTABLE = [NAME, ...FEATURES];

function wholeDollars(amount: number | null): number | null {
  return amount === null ? null : Math.round(amount);
}

/**
 * The apartments that win a row: every one tied for the best value. Nobody wins when fewer than two
 * values are known or they're all the same, and a fully leased apartment can't, since nobody can rent it.
 */
function bestApartments(feature: Feature, apartments: Apartment[], classes: CampusClass[]): Set<Apartment> {
  const known = apartments.flatMap((apartment) => {
    const value = feature.sortValue(apartment, classes);
    return typeof value === "number" && apartment.available !== LEASED ? [{ apartment, value }] : [];
  });
  const values = known.map(({ value }) => value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  if (!feature.best || known.length < 2 || low === high) {
    return new Set();
  }
  const best = feature.best === "lowest" ? low : high;
  return new Set(known.filter(({ value }) => value === best).map(({ apartment }) => apartment));
}

export interface TableActions {
  onSelect: (apartmentId: string) => void;
  onRemove: (apartmentId: string) => void;
  /** Opens the Search tab, where the person chooses what they're looking for. */
  onChooseNeeds: () => void;
  /** The map building behind a saved row, so its floor plans can be checked against the person's needs. */
  buildingFor: (buildingId: string) => BuildingWithDetails | undefined;
}

/** How the table is ordered: the order things were added, newest first, best fit for the person's needs, or by a column. */
const ADDED = "added";
const NEWEST = "newest";
const BEST_FIT = "fit";

const CHECK_ICONS = { yes: "check", no: "x", unknown: "question-mark" } as const;

/**
 * Apartments side by side: a column each, in the order they were added, and a row for each thing to
 * compare, with the best value marked. A Sort by menu or a click on a row's name reorders the
 * apartments, "Only show differences" hides rows where they all match, and a click on an apartment's
 * name finds it on the map.
 */
export class ComparisonTable {
  private apartments: Apartment[] = [];
  private classes: CampusClass[] = [];
  private needs: ApartmentNeeds = NO_NEEDS;
  private sortChoice = ADDED;
  private sortAscending = true;
  private readonly differencesOnly = document.querySelector<HTMLInputElement>("#compare-differences");

  constructor(
    private readonly table: HTMLTableElement,
    private readonly sortSelect: HTMLSelectElement,
    private readonly actions: TableActions,
  ) {
    SORTABLE.forEach((feature, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = feature.label;
      sortSelect.add(option);
    });
    sortSelect.addEventListener("change", () => {
      this.sortChoice = sortSelect.value;
      this.sortAscending = true;
      this.render();
    });
    this.differencesOnly?.addEventListener("change", () => this.render());
  }

  showApartments(apartments: Apartment[]): void {
    this.apartments = apartments;
    this.render();
  }

  /** Updates the "Avg walk to classes" row when the person's classes change. */
  showClasses(classes: CampusClass[]): void {
    this.classes = classes;
    this.render();
  }

  /** Updates the "Fits your needs" row and the best-fit badge when the person's needs change. */
  showNeeds(needs: ApartmentNeeds): void {
    this.needs = needs;
    this.render();
  }

  private place(apartment: Apartment): ComparedPlace {
    return { apartment, building: apartment.savedBuildingId ? this.actions.buildingFor(apartment.savedBuildingId) : undefined };
  }

  private sortBy(sortIndex: number): void {
    const choice = String(sortIndex);
    this.sortAscending = choice === this.sortChoice ? !this.sortAscending : true;
    this.sortChoice = choice;
    this.sortSelect.value = choice;
    this.render();
  }

  private sortedApartments(): Apartment[] {
    if (this.sortChoice === ADDED) {
      return this.apartments;
    }
    if (this.sortChoice === NEWEST) {
      return [...this.apartments].reverse();
    }
    if (this.sortChoice === BEST_FIT) {
      return rankByFit(this.apartments.map((apartment) => this.place(apartment)), this.needs, this.classes).map((place) => place.apartment);
    }
    const { sortValue } = SORTABLE[Number(this.sortChoice)];
    const direction = this.sortAscending ? 1 : -1;
    return [...this.apartments].sort((first, second) => {
      const a = sortValue(first, this.classes);
      const b = sortValue(second, this.classes);
      if (a === null || b === null) {
        return a === b ? 0 : a === null ? 1 : -1; // Missing values always go last.
      }
      return (a < b ? -1 : a > b ? 1 : 0) * direction;
    });
  }

  private render(): void {
    const places = this.apartments.map((apartment) => this.place(apartment));
    const bestId = bestFitId(places, this.needs, this.classes);
    this.showNote("#compare-fit-note", describeSetAside(setAsideNeeds(places, this.needs, this.classes), this.needs));

    const apartments = this.sortedApartments();
    const body = document.createElement("tbody");
    let hiddenRows = 0;
    if (apartments.length === 0) {
      body.append(buildMessageRow("Save places to compare them here.", 1));
    } else {
      const rows = [this.buildFitRow(apartments), ...FEATURES.map((feature, index) => this.buildFeatureRow(feature, index, apartments))];
      const shown = rows.filter((row) => !row.allSame || !this.hidesMatches());
      hiddenRows = rows.length - shown.length;
      body.append(...shown.map((row) => row.element));
      if (shown.length === 0) {
        body.append(buildMessageRow("These apartments match on everything here.", apartments.length + 1));
      }
    }
    if (this.differencesOnly) {
      this.differencesOnly.disabled = apartments.length < 2;
    }
    this.showNote("#compare-hidden-note", hiddenRows > 0 ? `${hiddenRows} matching ${hiddenRows === 1 ? "row" : "rows"} hidden` : null);

    this.table.replaceChildren(...(apartments.length > 0 ? [this.buildHead(apartments, bestId)] : []), body);
  }

  /** Whether rows where every apartment is the same are hidden; with one apartment, every row would be. */
  private hidesMatches(): boolean {
    return this.apartments.length > 1 && this.differencesOnly?.checked === true;
  }

  /** Shows a line of text above the table, or hides it. */
  private showNote(selector: string, message: string | null): void {
    const note = document.querySelector<HTMLElement>(selector);
    if (note) {
      note.textContent = message ?? "";
      note.hidden = message === null;
    }
  }

  private buildHead(apartments: Apartment[], bestId: string | null): HTMLTableSectionElement {
    const head = document.createElement("thead");
    const row = document.createElement("tr");
    row.append(document.createElement("td"), ...apartments.map((apartment) => this.buildApartmentHeading(apartment, apartment.id === bestId)));
    head.append(row);
    return head;
  }

  /** An apartment's name (which finds it on the map), its badge, and its buttons. */
  private buildApartmentHeading(apartment: Apartment, isBestFit: boolean): HTMLTableCellElement {
    const heading = document.createElement("th");
    heading.scope = "col";
    const name = document.createElement("button");
    name.type = "button";
    name.className = "compare-name";
    name.title = "Show on map";
    name.textContent = NAME.render(apartment, this.classes);
    name.addEventListener("click", () => this.actions.onSelect(apartment.id));
    heading.append(name);
    if (isBestFit) {
      const badge = document.createElement("span");
      badge.className = "best-fit-badge";
      badge.textContent = "Best for you";
      heading.append(badge);
    }
    const buttons = document.createElement("div");
    buttons.className = "compare-actions";
    if (apartment.listingUrl) {
      const link = document.createElement("a");
      link.href = apartment.listingUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Listing";
      buttons.append(link);
    }
    if (apartment.source === MANUAL_SOURCE || apartment.savedBuildingId) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${apartment.title}`);
      remove.addEventListener("click", () => this.actions.onRemove(apartment.id));
      buttons.append(remove);
    }
    heading.append(buttons);
    return heading;
  }

  /** A row's name, which sorts the apartments by it. */
  private buildRowHeading(label: string, isSorted: boolean, onSort: () => void): HTMLTableCellElement {
    const heading = document.createElement("th");
    heading.scope = "row";
    const button = document.createElement("button");
    button.type = "button";
    button.title = "Sort apartments by this";
    button.textContent = label + (isSorted ? (this.sortAscending ? " ▲" : " ▼") : "");
    button.addEventListener("click", onSort);
    heading.append(button);
    return heading;
  }

  private buildFeatureRow(feature: Feature, index: number, apartments: Apartment[]): ComparisonRow {
    const sortIndex = index + 1; // After the apartment's name in SORTABLE.
    const element = document.createElement("tr");
    element.append(this.buildRowHeading(feature.label, String(sortIndex) === this.sortChoice, () => this.sortBy(sortIndex)));
    const best = bestApartments(feature, apartments, this.classes);
    for (const apartment of apartments) {
      const cell = document.createElement("td");
      cell.append(feature.element?.(apartment) ?? feature.render(apartment, this.classes));
      if (best.has(apartment)) {
        const marker = document.createElement("span");
        marker.className = "best-value";
        marker.textContent = "Best";
        cell.append(" ", marker); // The space lets the marker wrap under a long value.
      }
      element.append(cell);
    }
    return { element, allSame: areAllSame(apartments.map((apartment) => feature.render(apartment, this.classes))) };
  }

  /** "Fits your needs": a check or cross for each choice, or one prompt to make some. Its name sorts best fit first. */
  private buildFitRow(apartments: Apartment[]): ComparisonRow {
    const element = document.createElement("tr");
    element.append(
      this.buildRowHeading("Fits your needs", this.sortChoice === BEST_FIT, () => {
        this.sortChoice = BEST_FIT;
        this.sortAscending = true;
        this.sortSelect.value = BEST_FIT;
        this.render();
      }),
    );
    if (!hasNeeds(this.needs)) {
      const cell = document.createElement("td");
      cell.colSpan = apartments.length;
      const prompt = document.createElement("button");
      prompt.type = "button";
      prompt.className = "link-button";
      prompt.textContent = "Choose what you're looking for in Search";
      prompt.addEventListener("click", () => this.actions.onChooseNeeds());
      cell.append(prompt);
      element.append(cell);
      return { element, allSame: true };
    }
    const cells = apartments.map((apartment) => this.buildFitCell(apartment));
    element.append(...cells);
    return { element, allSame: areAllSame(cells.map((cell) => cell.textContent ?? "")) };
  }

  private buildFitCell(apartment: Apartment): HTMLTableCellElement {
    const cell = document.createElement("td");
    const list = document.createElement("ul");
    list.className = "fit-checks";
    for (const check of checkNeeds(this.place(apartment), this.needs, this.classes)) {
      const item = document.createElement("li");
      item.dataset.result = check.result;
      item.append(icon(CHECK_ICONS[check.result]), check.text);
      list.append(item);
    }
    cell.append(list);
    return cell;
  }
}

interface ComparisonRow {
  element: HTMLTableRowElement;
  /** Every apartment shows the same thing, so the row doesn't help choose between them. */
  allSame: boolean;
}

function areAllSame(values: string[]): boolean {
  return values.every((value) => value === values[0]);
}

function buildMessageRow(message: string, columns: number): HTMLTableRowElement {
  const row = document.createElement("tr");
  row.className = "empty-row";
  const cell = document.createElement("td");
  cell.colSpan = columns;
  cell.textContent = message;
  row.append(cell);
  return row;
}
