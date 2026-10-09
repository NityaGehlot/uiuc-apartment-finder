import "./style.css";
import { prefillApartmentForm, setUpAddApartmentForm } from "./addApartmentForm.ts";
import { type ApartmentBuilding, type BuildingDetails, mergeBuildingDetails } from "./apartmentBuilding.ts";
import { ComparisonTable } from "./comparisonTable.ts";
import { MapSwitcher } from "./mapSwitcher.ts";
import { loadSavedApartments, saveApartments } from "./savedApartments.ts";

const listingsStatus = document.querySelector<HTMLElement>("#listings-status")!;
const buildingsStatus = document.querySelector<HTMLElement>("#buildings-status")!;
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
    /** Loads a JSON file from public/data; BASE_URL keeps the path right when hosted in a subfolder. */
async function loadDataFile<T>(fileName: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${fileName}`);
  if (!response.ok) {
    throw new Error(`${fileName}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

async function loadApartmentBuildings(): Promise<void> {
  try {
    const [{ buildings }, { buildings: detailsByName }] = await Promise.all([
      loadDataFile<{ buildings: ApartmentBuilding[] }>("apartment-buildings.json"),
      loadDataFile<{ buildings: Record<string, BuildingDetails> }>("building-details.json"),
    ]);
    const buildingsWithDetails = mergeBuildingDetails(buildings, detailsByName);
    apartmentMap.showBuildings(buildingsWithDetails, (building) =>
      prefillApartmentForm(addApartmentForm, {
        name: building.name,
        address: building.address,
        rentPerPerson: building.details.rentPerPersonFrom ?? null,
        listingUrl: building.website,
      }),
    );
    buildingsStatus.textContent = `${buildingsWithDetails.length} apartment buildings near campus. Click a blue pin to see details or visit its website.`;
  } catch {
    buildingsStatus.textContent = "Couldn't load apartment buildings. Reload the page to try again; apartments you added still work.";
    buildingsStatus.dataset.kind = "error";
  }
}

showAll();
void loadApartmentBuildings();
  },
});

let manualApartments = loadSavedApartments();

function showAll(): void {
  apartmentMap.showApartments(manualApartments);
  comparisonTable.showApartments(manualApartments);
}

const addApartmentForm = document.querySelector<HTMLFormElement>("#add-apartment-form")!;

setUpAddApartmentForm(addApartmentForm, (apartment) => {
  manualApartments = [...manualApartments, apartment];
  if (!saveApartments(manualApartments)) {
    listingsStatus.textContent = "Your browser blocked saving, so added apartments will disappear when you reload.";
  }
  /** Loads a JSON file from public/data; BASE_URL keeps the path right when hosted in a subfolder. */
async function loadDataFile<T>(fileName: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${fileName}`);
  if (!response.ok) {
    throw new Error(`${fileName}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

async function loadApartmentBuildings(): Promise<void> {
  try {
    const [{ buildings }, { buildings: detailsByName }] = await Promise.all([
      loadDataFile<{ buildings: ApartmentBuilding[] }>("apartment-buildings.json"),
      loadDataFile<{ buildings: Record<string, BuildingDetails> }>("building-details.json"),
    ]);
    const buildingsWithDetails = mergeBuildingDetails(buildings, detailsByName);
    apartmentMap.showBuildings(buildingsWithDetails, (building) =>
      prefillApartmentForm(addApartmentForm, {
        name: building.name,
        address: building.address,
        rentPerPerson: building.details.rentPerPersonFrom ?? null,
        listingUrl: building.website,
      }),
    );
    buildingsStatus.textContent = `${buildingsWithDetails.length} apartment buildings near campus. Click a blue pin to see details or visit its website.`;
  } catch {
    buildingsStatus.textContent = "Couldn't load apartment buildings. Reload the page to try again; apartments you added still work.";
    buildingsStatus.dataset.kind = "error";
  }
}

showAll();
void loadApartmentBuildings();
});

/** Loads a JSON file from public/data; BASE_URL keeps the path right when hosted in a subfolder. */
async function loadDataFile<T>(fileName: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${fileName}`);
  if (!response.ok) {
    throw new Error(`${fileName}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

async function loadApartmentBuildings(): Promise<void> {
  try {
    const [{ buildings }, { buildings: detailsByName }] = await Promise.all([
      loadDataFile<{ buildings: ApartmentBuilding[] }>("apartment-buildings.json"),
      loadDataFile<{ buildings: Record<string, BuildingDetails> }>("building-details.json"),
    ]);
    const buildingsWithDetails = mergeBuildingDetails(buildings, detailsByName);
    apartmentMap.showBuildings(buildingsWithDetails, (building) =>
      prefillApartmentForm(addApartmentForm, {
        name: building.name,
        address: building.address,
        rentPerPerson: building.details.rentPerPersonFrom ?? null,
        listingUrl: building.website,
      }),
    );
    buildingsStatus.textContent = `${buildingsWithDetails.length} apartment buildings near campus. Click a blue pin to see details or visit its website.`;
  } catch {
    buildingsStatus.textContent = "Couldn't load apartment buildings. Reload the page to try again; apartments you added still work.";
    buildingsStatus.dataset.kind = "error";
  }
}

showAll();
void loadApartmentBuildings();
