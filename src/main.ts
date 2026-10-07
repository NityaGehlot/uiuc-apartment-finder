import "./style.css";
import type { Apartment } from "./apartment.ts";
import { setUpAddApartmentForm } from "./addApartmentForm.ts";
import { ComparisonTable } from "./comparisonTable.ts";
import { MapSwitcher } from "./mapSwitcher.ts";
import { loadSavedApartments, saveApartments } from "./savedApartments.ts";

interface ListingsFile {
  fetchedAt: string;
  apartments: Apartment[];
}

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

let scrapedApartments: Apartment[] = [];
let manualApartments = loadSavedApartments();

function showAll(): void {
  const apartments = [...manualApartments, ...scrapedApartments];
  apartmentMap.showApartments(apartments);
  comparisonTable.showApartments(apartments);
}

setUpAddApartmentForm(document.querySelector<HTMLFormElement>("#add-apartment-form")!, (apartment) => {
  manualApartments = [...manualApartments, apartment];
  if (!saveApartments(manualApartments)) {
    listingsStatus.textContent = "Your browser blocked saving, so added apartments will disappear when you reload.";
  }
  showAll();
});

async function loadListings(): Promise<void> {
  showAll(); // Show anything the user added right away, while listings load.
  try {
    // BASE_URL keeps the path right when the site is hosted in a subfolder, like on GitHub Pages.
    const response = await fetch(`${import.meta.env.BASE_URL}data/listings.json`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const listings = (await response.json()) as ListingsFile;
    scrapedApartments = listings.apartments;
    const updated = new Date(listings.fetchedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    listingsStatus.textContent =
      scrapedApartments.length > 0
        ? `${scrapedApartments.length} listings from local landlords, last updated ${updated}.`
        : "No landlord listings right now. You can still add apartments yourself below.";
    showAll();
  } catch {
    listingsStatus.textContent = "Couldn't load landlord listings. Reload the page to try again; apartments you added are still shown.";
    listingsStatus.dataset.kind = "error";
  }
}

void loadListings();
