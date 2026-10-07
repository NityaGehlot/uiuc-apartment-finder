import type { Apartment } from "./apartment.ts";
import { formatBedrooms, formatRentPerPerson } from "./format.ts";

/**
 * The popup shown when an apartment pin is clicked, on either map. When the apartment has a
 * listing, the whole popup is a link to it, so a click anywhere on the card opens the listing.
 */
export function buildApartmentPopup(apartment: Apartment): HTMLElement {
  const popup = apartment.listingUrl ? buildListingLink(apartment.listingUrl) : document.createElement("div");
  popup.classList.add("apartment-popup");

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
    const hint = document.createElement("span");
    hint.className = "apartment-popup__hint";
    hint.textContent = "Click to open the listing ↗";
    popup.append(hint);
  }
  return popup;
}

function buildListingLink(listingUrl: string): HTMLAnchorElement {
  const link = document.createElement("a");
  link.href = listingUrl;
  link.target = "_blank";
  link.rel = "noopener";
  link.classList.add("apartment-popup--link");
  return link;
}
