import { type Apartment, MANUAL_SOURCE, rentPerPerson } from "./apartment.ts";
import { estimatedWalkingMinutes, MAIN_QUAD, metersToMiles, straightLineMeters } from "./distance.ts";
import { formatBedrooms, formatDollars } from "./format.ts";
import { averageWalkMinutes, type CampusClass } from "./myClasses.ts";

interface Column {
  label: string;
  /** The value used for sorting; null sorts last. `classes` are the signed-in person's classes. */
  sortValue: (apartment: Apartment, classes: CampusClass[]) => number | string | null;
  render: (apartment: Apartment, classes: CampusClass[]) => string;
}

const COLUMNS: Column[] = [
  { label: "Apartment", sortValue: (a) => a.title.toLowerCase(), render: (a) => a.title },
  { label: "Address", sortValue: (a) => a.address.toLowerCase(), render: (a) => a.address },
  { label: "Rent / person", sortValue: rentPerPerson, render: (a) => formatDollars(rentPerPerson(a)) },
  {
    label: "Listed rent",
    sortValue: (a) => a.monthlyRent,
    render: (a) => (a.monthlyRent === null ? "—" : `${formatDollars(a.monthlyRent)} ${a.rentIsPerPerson ? "per person" : "whole unit"}`),
  },
  { label: "Beds", sortValue: (a) => a.bedrooms, render: (a) => formatBedrooms(a.bedrooms) },
  { label: "Baths", sortValue: (a) => a.bathrooms, render: (a) => (a.bathrooms === null ? "—" : String(a.bathrooms)) },
  { label: "Sq ft", sortValue: (a) => a.squareFeet, render: (a) => (a.squareFeet === null ? "—" : a.squareFeet.toLocaleString()) },
  {
    label: "Walk to Quad",
    sortValue: (a) => estimatedWalkingMinutes(a, MAIN_QUAD),
    render: (a) => `${estimatedWalkingMinutes(a, MAIN_QUAD)} min (${metersToMiles(straightLineMeters(a, MAIN_QUAD)).toFixed(1)} mi)`,
  },
  {
    label: "Avg walk to classes",
    sortValue: (a, classes) => averageWalkMinutes(a, classes),
    render: (a, classes) => (classes.length ? `${averageWalkMinutes(a, classes)} min` : "Add classes"),
  },
  { label: "Available", sortValue: (a) => a.available, render: (a) => a.available || "—" },
  { label: "Pets", sortValue: (a) => a.petPolicy, render: (a) => a.petPolicy || "—" },
  { label: "Source", sortValue: (a) => a.source, render: (a) => a.source },
];

export interface TableActions {
  onSelect: (apartmentId: string) => void;
  onRemove: (apartmentId: string) => void;
}

/** A sortable table comparing apartments side by side. Click a header to sort, a row to find it on the map. */
export class ComparisonTable {
  private apartments: Apartment[] = [];
  private classes: CampusClass[] = [];
  private sortColumn = 2; // Rent per person, cheapest first.
  private sortAscending = true;

  constructor(
    private readonly table: HTMLTableElement,
    private readonly actions: TableActions,
  ) {}

  showApartments(apartments: Apartment[]): void {
    this.apartments = apartments;
    this.render();
  }

  /** Updates the "Avg walk to classes" column when the person's classes change. */
  showClasses(classes: CampusClass[]): void {
    this.classes = classes;
    this.render();
  }

  private sortBy(columnIndex: number): void {
    this.sortAscending = columnIndex === this.sortColumn ? !this.sortAscending : true;
    this.sortColumn = columnIndex;
    this.render();
  }

  private sortedApartments(): Apartment[] {
    const { sortValue } = COLUMNS[this.sortColumn];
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
      const arrow = index === this.sortColumn ? (this.sortAscending ? " ▲" : " ▼") : "";
      button.textContent = column.label + arrow;
      button.addEventListener("click", () => this.sortBy(index));
      header.append(button);
      headerRow.append(header);
    });
    headerRow.append(document.createElement("th"));

    const body = document.createElement("tbody");
    for (const apartment of this.sortedApartments()) {
      body.append(this.buildRow(apartment));
    }
    if (this.apartments.length === 0) {
      body.append(buildEmptyRow());
    }

    const head = document.createElement("thead");
    head.append(headerRow);
    this.table.replaceChildren(head, body);
  }

  private buildRow(apartment: Apartment): HTMLTableRowElement {
    const row = document.createElement("tr");
    row.title = "Show on map";
    row.addEventListener("click", () => this.actions.onSelect(apartment.id));
    for (const column of COLUMNS) {
      const cell = document.createElement("td");
      cell.textContent = column.render(apartment, this.classes);
      row.append(cell);
    }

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
    if (apartment.source === MANUAL_SOURCE) {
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
  cell.colSpan = COLUMNS.length + 1;
  cell.textContent = "No apartments to compare yet. Add one with the form below.";
  row.append(cell);
  return row;
}
