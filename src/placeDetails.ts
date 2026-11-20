import { isWebLink, streetViewUrl } from "./apartmentBuilding.ts";
import { buildPhoto, buildStreetViewLink } from "./buildingDetails.ts";
import type { TravelPlanner } from "./classTravel.ts";
import { estimatedWalkingMinutes, type LatLng, metersToMiles } from "./distance.ts";
import { categoryLabel, type NearbyPlace, type PlaceCategory } from "./nearbyPlaces.ts";

/** Where someone came from when they opened a place, so it can say how far away it is. */
export interface PlaceOrigin extends LatLng {
  name: string;
}

/** The place's own website, or a web search when OpenStreetMap doesn't have one. */
export function placeLink(place: NearbyPlace): { url: string; label: string } {
  if (place.website && isWebLink(place.website)) {
    return { url: place.website, label: "Visit website ↗" };
  }
  const query = `${place.name} ${place.address ?? "Champaign IL"}`;
  return { url: `https://www.google.com/search?q=${encodeURIComponent(query)}`, label: "Search for this place ↗" };
}

/** Details for the side panel about a nearby place, with a way back to the apartment. */
export function buildPlaceDetails(place: NearbyPlace, origin: PlaceOrigin, onBack: () => void, travel?: TravelPlanner): HTMLElement {
  const details = document.createElement("div");
  details.className = "building-details";

  const back = document.createElement("button");
  back.type = "button";
  back.className = "place-details__back";
  back.textContent = `← Back to ${origin.name}`;
  back.addEventListener("click", onBack);

  const summary = document.createElement("div");
  summary.className = "apartment-details";
  const title = document.createElement("h3");
  title.textContent = place.name;
  const kind = document.createElement("div");
  kind.className = "apartment-details__rent";
  kind.textContent = categoryLabel(place.category);
  const facts = document.createElement("ul");
  facts.className = "building-details__facts";
  const walk = document.createElement("li");
  // The estimate until the walking route arrives, then the route's own time, so it matches the map.
  const showWalk = () => {
    const trip = travel?.trip("walk", origin, place);
    walk.textContent = trip
      ? `${trip.minutes} min walk from ${origin.name}${trip.meters === null ? "" : ` · ${metersToMiles(trip.meters).toFixed(1)} mi`}`
      : `About ${estimatedWalkingMinutes(origin, place)} min walk from ${origin.name}`;
  };
  showWalk();
  const stop = travel?.onChange(() => {
    if (!details.isConnected) {
      stop?.();
      return;
    }
    showWalk();
  });
  const lines = [place.address, walk, place.hours && `Hours: ${place.hours}`, place.phone && `Phone: ${place.phone}`];
  for (const line of lines) {
    if (line instanceof HTMLElement) {
      facts.append(line);
    } else if (line) {
      const item = document.createElement("li");
      item.textContent = line;
      facts.append(item);
    }
  }
  summary.append(title, kind, facts);

  const link = placeLink(place);
  const website = document.createElement("a");
  website.className = "building-details__website";
  website.href = link.url;
  website.target = "_blank";
  website.rel = "noopener";
  website.textContent = link.label;

  // Its street-level photo at the top, like an apartment's; a picture of its kind when there's none, or it won't load.
  // A bus stop has neither, just its details.
  const category = place.category;
  if (category === "bus") {
    details.append(back, summary, website, buildStreetViewLink(streetViewUrl(place)));
    return details;
  }
  const top = place.photo ? buildPhoto(place.photo, place.name, (figure) => figure.replaceWith(buildCategoryPicture(category))) : buildCategoryPicture(category);
  details.append(back, top, summary, website, buildStreetViewLink(streetViewUrl(place)));
  return details;
}

/** Simple line drawings, one for each kind of place but bus stops (24 by 24, drawn with strokes). */
const CATEGORY_DRAWINGS: Record<Exclude<PlaceCategory, "bus">, string> = {
  grocery: "M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2 M9 20h.01 M17 20h.01",
  restaurant: "M7 3v8a2 2 0 0 0 2 2v8 M5 3v6 M9 3v6 M17 3c-2 0-3 2-3 5v5h3v8",
  coffee: "M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 11h1.5a2.5 2.5 0 0 1 0 5H16 M8 3v3 M12 3v3",
  pharmacy: "M10.5 3.5l-7 7a4.95 4.95 0 0 0 7 7l7-7a4.95 4.95 0 0 0-7-7z M7 7l7 7",
  gym: "M6 7v10 M18 7v10 M3 9v6 M21 9v6 M6 12h12",
  laundry: "M5 3h14v18H5z M5 7h14 M12 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8 5h.01",
  library: "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4z M20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z",
  park: "M12 3l6 8h-3l4 6H5l4-6H6z M12 17v4",
};

/** A drawn picture of the place's kind, in the photo's spot, so a place without a photo still looks finished. */
function buildCategoryPicture(category: Exclude<PlaceCategory, "bus">): HTMLElement {
  const picture = document.createElement("div");
  picture.className = "place-details__picture";
  picture.dataset.category = category;
  picture.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CATEGORY_DRAWINGS[category]}" /></svg>`;
  return picture;
}
