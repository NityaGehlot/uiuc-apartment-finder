import { type Apartment, MANUAL_SOURCE, rentPerPerson } from "./apartment.ts";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { type ApartmentNeeds, hasNeeds, NO_NEEDS } from "./apartmentNeeds.ts";
import { MAIN_QUAD, metersToMiles, straightLineMeters } from "./distance.ts";
import { formatBedrooms, formatDollars } from "./format.ts";
import { averageWalkMinutes, type CampusClass } from "./myClasses.ts";
import { formatAverageWalk, formatWalk, walkInfo, walkingMinutes } from "./walkTimes.ts";
import { bestFitId, checkNeeds, type ComparedPlace, describeSetAside, rankByFit, setAsideNeeds } from "./needsFit.ts";
import { buildTrueCost, trueCostOfApartment } from "./trueCost.ts";
import { icon } from "./icons.ts";

interface Column {
  label: string;
  /** The value used for sorting; null sorts last. `classes` are the signed-in person's classes. */
  sortValue: (apartment: Apartment, classes: CampusClass[]) => number | string | null;
  render: (apartment: Apartment, classes: CampusClass[]) => string;
  /** Something to show instead of the plain text, like a breakdown that opens. */
  element?: (apartment: Apartment) => HTMLElement | null;
}

const COLUMNS: Column[] = [
  { label: "Apartment", sortValue: (a) => a.title.toLowerCase(), render: (a) => a.title },
  { label: "Address", sortValue: (a) => a.address.toLowerCase(), render: (a) => a.address },
  { label: "Rent / person", sortValue: rentPerPerson, render: (a) => formatDollars(rentPerPerson(a)) },
  {
    label: "True monthly / person",
    sortValue: (a) => trueCostOfApartment(a)?.total ?? null,
    render: (a) => formatDollars(trueCostOfApartment(a)?.total ?? null),
    element: (a) => {
      const cost = trueCostOfApartment(a);
      if (!cost) {
        return null;
      }
      const breakdown = buildTrueCost(cost, null);
      // Opening the breakdown isn't a click on the row, which would find the apartment on the map.
      breakdown.addEventListener("click", (event) => event.stopPropagation());
      return breakdown;
    },
  },
  {
    label: "Listed rent",
    sortValue: (a) => a.monthlyRent,
    render: (a) => a.labels?.listedRent ?? (a.monthlyRent === null ? "—" : `${formatDollars(a.monthlyRent)} ${a.rentIsPerPerson ? "per person" : "whole unit"}`),
  },
  { label: "Beds", sortValue: (a) => a.bedrooms, render: (a) => a.labels?.bedrooms ?? formatBedrooms(a.bedrooms) },
  { label: "Baths", sortValue: (a) => a.bathrooms, render: (a) => a.labels?.bathrooms ?? (a.bathrooms === null ? "—" : String(a.bathrooms)) },
  { label: "Sq ft", sortValue: (a) => a.squareFeet, render: (a) => a.labels?.squareFeet ?? (a.squareFeet === null ? "—" : a.squareFeet.toLocaleString()) },
  {
    label: "Walk to Quad",
    sortValue: (a) => walkingMinutes(a, MAIN_QUAD),
    render: (a) => {
      const walk = walkInfo(a, MAIN_QUAD);
      // The route's own length when it's known; the straight-line distance alongside an estimate.
      return `${formatWalk(a, MAIN_QUAD)} (${metersToMiles(walk.meters ?? straightLineMeters(a, MAIN_QUAD)).toFixed(1)} mi)`;
    },
  },
  {
    label: "Avg walk to classes",
    sortValue: (a, classes) => averageWalkMinutes(a, classes),
    render: (a, classes) => formatAverageWalk(a, classes) ?? "Add classes",
  },
  { label: "Available", sortValue: (a) => a.available, render: (a) => a.available || "—" },
  // How many amenities its landlord's page lists; unknown ones sort last.
  { label: "Amenities", sortValue: (a) => a.amenities?.length ?? null, render: (a) => a.amenities?.join(", ") || "—" },
  { label: "Pets", sortValue: (a) => a.petPolicy, render: (a) => a.petPolicy || "—" },
  { label: "Source", sortValue: (a) => a.source, render: (a) => a.source },
];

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
 * A table comparing apartments side by side, in the order they were added. A Sort by menu or a click
 * on a column header reorders it, and a click on a row finds that apartment on the map.
 */
export class ComparisonTable {
  private apartments: Apartment[] = [];
  private classes: CampusClass[] = [];
  private needs: ApartmentNeeds = NO_NEEDS;
  private sortChoice = ADDED;
  private sortAscending = true;

  constructor(
    private readonly table: HTMLTableElement,
    private readonly sortSelect: HTMLSelectElement,
    private readonly actions: TableActions,
  ) {
    COLUMNS.forEach((column, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = column.label;
      sortSelect.add(option);
    });
    sortSelect.addEventListener("change", () => {
      this.sortChoice = sortSelect.value;
      this.sortAscending = true;
      this.render();
    });
  }

  showApartments(apartments: Apartment[]): void {
    this.apartments = apartments;
    this.render();
  }

  /** Updates the "Avg walk to classes" column when the person's classes change. */
  showClasses(classes: CampusClass[]): void {
    this.classes = classes;
    this.render();
  }

  /** Updates the "Fits your needs" column and the best-fit badge when the person's needs change. */
  showNeeds(needs: ApartmentNeeds): void {
    this.needs = needs;
    this.render();
  }

  private place(apartment: Apartment): ComparedPlace {
    return { apartment, building: apartment.savedBuildingId ? this.actions.buildingFor(apartment.savedBuildingId) : undefined };
  }

  private sortBy(columnIndex: number): void {
    const choice = String(columnIndex);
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
    const { sortValue } = COLUMNS[Number(this.sortChoice)];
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
    const headerRow = document.createElement("tr");
    COLUMNS.forEach((column, index) => {
      const header = document.createElement("th");
      header.scope = "col";
      const button = document.createElement("button");
      button.type = "button";
      const arrow = String(index) === this.sortChoice ? (this.sortAscending ? " ▲" : " ▼") : "";
      button.textContent = column.label + arrow;
      button.addEventListener("click", () => this.sortBy(index));
      header.append(button);
      headerRow.append(header);
      if (index === 0) {
        headerRow.append(this.buildFitHeader());
      }
    });
    headerRow.append(document.createElement("th"));

    const body = document.createElement("tbody");
    const places = this.apartments.map((apartment) => this.place(apartment));
    const bestId = bestFitId(places, this.needs, this.classes);
    this.showSetAsideNote(describeSetAside(setAsideNeeds(places, this.needs, this.classes), this.needs));
    for (const apartment of this.sortedApartments()) {
      body.append(this.buildRow(apartment, apartment.id === bestId));
    }
    if (this.apartments.length === 0) {
      body.append(buildEmptyRow());
    }

    const head = document.createElement("thead");
    head.append(headerRow);
    this.table.replaceChildren(head, body);
  }

  /** Says which choices "Best for you" set aside because none of the saved apartments meets them. */
  private showSetAsideNote(message: string | null): void {
    const note = document.querySelector<HTMLElement>("#compare-fit-note");
    if (note) {
      note.textContent = message ?? "";
      note.hidden = message === null;
    }
  }

  /** "Fits your needs" sorts best fit first, like choosing Best fit in the Sort by menu. */
  private buildFitHeader(): HTMLTableCellElement {
    const header = document.createElement("th");
    header.scope = "col";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Fits your needs" + (this.sortChoice === BEST_FIT ? " ▲" : "");
    button.addEventListener("click", () => {
      this.sortChoice = BEST_FIT;
      this.sortSelect.value = BEST_FIT;
      this.render();
    });
    header.append(button);
    return header;
  }

  private buildFitCell(apartment: Apartment): HTMLTableCellElement {
    const cell = document.createElement("td");
    cell.className = "fit-cell";
    if (!hasNeeds(this.needs)) {
      const prompt = document.createElement("button");
      prompt.type = "button";
      prompt.className = "link-button";
      prompt.textContent = "Choose what you're looking for in Search";
      prompt.addEventListener("click", (event) => {
        // Not a click on the row, which would find the apartment on the map.
        event.stopPropagation();
        this.actions.onChooseNeeds();
      });
      cell.append(prompt);
      return cell;
    }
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

  private buildRow(apartment: Apartment, isBestFit: boolean): HTMLTableRowElement {
    const row = document.createElement("tr");
    row.title = "Show on map";
    row.classList.toggle("best-fit-row", isBestFit);
    row.addEventListener("click", () => this.actions.onSelect(apartment.id));
    COLUMNS.forEach((column, index) => {
      const cell = document.createElement("td");
      const shown = column.element?.(apartment);
      if (shown) {
        cell.append(shown);
      } else {
        cell.textContent = column.render(apartment, this.classes);
      }
      row.append(cell);
      if (index === 0) {
        if (isBestFit) {
          const badge = document.createElement("span");
          badge.className = "best-fit-badge";
          badge.textContent = "Best for you";
          cell.append(badge);
        }
        row.append(this.buildFitCell(apartment));
      }
    });

    const actionCell = document.createElement("td");
    if (apartment.listingUrl) {
      const link = document.createElement("a");
      link.href = apartment.listingUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Listing";
      link.addEventListener("click", (event) => event.stopPropagation());
      actionCell.append(link);
    }
    if (apartment.source === MANUAL_SOURCE || apartment.savedBuildingId) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-button";
      remove.textContent = "Remove";
      remove.addEventListener("click", (event) => {
        event.stopPropagation();
        this.actions.onRemove(apartment.id);
      });
      actionCell.append(remove);
    }
    row.append(actionCell);
    return row;
  }
}

function buildEmptyRow(): HTMLTableRowElement {
  const row = document.createElement("tr");
  row.className = "empty-row";
  const cell = document.createElement("td");
  cell.colSpan = COLUMNS.length + 2; // The columns, "Fits your needs", and the buttons.
  cell.textContent = "Save places to compare them here.";
  row.append(cell);
  return row;
}
