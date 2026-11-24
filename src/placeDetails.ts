import { isWebLink, streetViewUrl } from "./apartmentBuilding.ts";
import { buildPhoto, buildStreetViewLink } from "./buildingDetails.ts";
import type { TravelPlanner } from "./classTravel.ts";
import { estimatedWalkingMinutes, type LatLng, metersToMiles } from "./distance.ts";
import { categoryLabel, type NearbyPlace, type PlaceCategory } from "./nearbyPlaces.ts";
import { icon, type IconName, linkOut } from "./icons.ts";

/** Where someone came from when they opened a place, so it can say how far away it is. */
export interface PlaceOrigin extends LatLng {
  name: string;
}

/** The place's own website, or a web search when OpenStreetMap doesn't have one. */
export function placeLink(place: NearbyPlace): { url: string; label: string } {
  if (place.website && isWebLink(place.website)) {
    return { url: place.website, label: "Visit website" };
  }
  const query = `${place.name} ${place.address ?? "Champaign IL"}`;
  return { url: `https://www.google.com/search?q=${encodeURIComponent(query)}`, label: "Search for this place" };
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
  linkOut(website, link.label);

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

/** The icon for each kind of place but bus stops, drawn in the photo's spot. */
const CATEGORY_ICONS: Record<Exclude<PlaceCategory, "bus">, IconName> = {
  grocery: "shopping-cart",
  restaurant: "tools-kitchen",
  coffee: "coffee",
  pharmacy: "pill",
  gym: "barbell",
  laundry: "wash-machine",
  library: "books",
  park: "trees",
};

/** A drawn picture of the place's kind, in the photo's spot, so a place without a photo still looks finished. */
function buildCategoryPicture(category: Exclude<PlaceCategory, "bus">): HTMLElement {
  const picture = document.createElement("div");
  picture.className = "place-details__picture";
  picture.dataset.category = category;
  picture.append(icon(CATEGORY_ICONS[category]));
  return picture;
}
