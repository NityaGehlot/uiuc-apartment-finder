import "./style.css";
import { setUpAddApartmentForm } from "./addApartmentForm.ts";
import { ComparisonTable } from "./comparisonTable.ts";
import { MapSwitcher } from "./mapSwitcher.ts";
import { loadSavedApartments, saveApartments } from "./savedApartments.ts";

const listingsStatus = document.querySelector<HTMLElement>("#listings-status")!;
const apartmentMap = new MapSwitcher({
  flatContainer: document.querySelector<HTMLElement>("#flat-map")!,
  threeDContainer: document.querySelector<HTMLElement>("#three-d-map")!,
  flatButton: document.querySelector<HTMLButtonElement>("#flat-map-button")!,
  threeDButton: document.querySelector<HTMLButtonElement>("#three-d-map-button")!,
});
const comparisonTable = new ComparisonTable(document.querySelector<HTMLTableElement>("#comparison-table")!, {
  onSelect: (apartmentId) => {
    apartmentMap.focusApartment(apartmentId);
    document.querySelector("#map-section")!.scrollIntoView({ behavior: "smooth", block: "center" });
  },
  onRemove: (apartmentId) => {
    manualApartments = manualApartments.filter((apartment) => apartment.id !== apartmentId);
    saveApartments(manualApartments);
    showAll();
  },
});

let manualApartments = loadSavedApartments();

function showAll(): void {
  apartmentMap.showApartments(manualApartments);
  comparisonTable.showApartments(manualApartments);
}

setUpAddApartmentForm(document.querySelector<HTMLFormElement>("#add-apartment-form")!, (apartment) => {
  manualApartments = [...manualApartments, apartment];
  if (!saveApartments(manualApartments)) {
    listingsStatus.textContent = "Your browser blocked saving, so added apartments will disappear when you reload.";
  }
  showAll();
});

showAll();
