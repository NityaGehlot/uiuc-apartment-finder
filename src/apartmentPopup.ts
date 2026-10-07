import type { Apartment } from "./apartment.ts";
import { formatBedrooms, formatRentPerPerson } from "./format.ts";

/** The popup shown when an apartment pin is clicked, on either map. */
export function buildApartmentPopup(apartment: Apartment): HTMLElement {
  const popup = document.createElement("div");
  popup.className = "apartment-popup";

  if (apartment.photoUrl) {
    const photo = document.createElement("img");
    photo.src = apartment.photoUrl;
    photo.alt = "";
    photo.loading = "lazy";
    popup.append(photo);
  }

  const title = document.createElement("strong");
  title.textContent = apartment.title;
  const rent = document.createElement("div");
  rent.className = "apartment-popup__rent";
  rent.textContent = formatRentPerPerson(apartment);
  const details = document.createElement("div");
  const bedrooms = formatBedrooms(apartment.bedrooms);
  details.textContent = `${bedrooms === "Studio" ? "Studio" : `${bedrooms} bed`} · ${apartment.address}`;
  popup.append(title, rent, details);

  if (apartment.listingUrl) {
    const link = document.createElement("a");
    link.href = apartment.listingUrl;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "View listing →";
    popup.append(link);
  }
  return popup;
}
