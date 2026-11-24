import type { Apartment } from "./apartment.ts";
import { streetViewUrl } from "./apartmentBuilding.ts";
import { type BuildingActions, buildStreetViewLink } from "./buildingDetails.ts";
import { formatBedrooms, formatRentPerPerson } from "./format.ts";
import { buildNearbySection } from "./nearbySection.ts";
import { linkOut } from "./icons.ts";

/** Details for the side panel about an apartment someone added by hand. */
export function buildApartmentDetails(apartment: Apartment, actions: BuildingActions): HTMLElement {
  const details = document.createElement("div");
  details.className = "building-details";

  const summary = document.createElement("div");
  summary.className = "apartment-details";
  const title = document.createElement("h3");
  title.textContent = apartment.title;
  const rent = document.createElement("div");
  rent.className = "apartment-details__rent";
  rent.textContent = formatRentPerPerson(apartment);
  const facts = document.createElement("div");
  const bedrooms = formatBedrooms(apartment.bedrooms);
  facts.textContent = `${bedrooms === "Studio" ? "Studio" : `${bedrooms} bed`} · ${apartment.address}`;
  const hero = document.createElement("div");
  hero.className = "apartment-details__hero";
  hero.append(title, rent);
  summary.append(hero, facts);
  details.append(summary);

  if (apartment.listingUrl) {
    const link = document.createElement("a");
    link.className = "building-details__website";
    link.href = apartment.listingUrl;
    link.target = "_blank";
    link.rel = "noopener";
    linkOut(link, "Open the listing");
    details.append(link);
  }
  details.append(buildStreetViewLink(streetViewUrl(apartment)));
  if (actions.nearbyPlaces().length) {
    details.append(buildNearbySection(apartment, actions.nearbyPlaces(), actions.markPlaces));
  }
  return details;
}
