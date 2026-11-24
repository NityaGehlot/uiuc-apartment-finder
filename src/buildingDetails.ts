import { type BuildingWithDetails, buildingLink, formatRentRange, isWebLink, streetViewUrl } from "./apartmentBuilding.ts";
import { type BuildingPhoto, loadPhotoAddress, photoCredit, photoPageUrl } from "./buildingPhoto.ts";
import { MAIN_QUAD } from "./distance.ts";
import { formatDollars } from "./format.ts";
import { type BuildingListing, describeLeaseStatus, formatCheckedOn, formatLayout, formatPerBed, formatSquareFeet, isFullyLeased, isLeased, rentPerBedRange } from "./listings.ts";
import type { CampusClass } from "./myClasses.ts";
import { amenityLabels } from "./amenities.ts";
import { buildTrueCost, type CostAdjustments, trueCostOfPlans } from "./trueCost.ts";
import type { NearbyPlace } from "./nearbyPlaces.ts";
import { buildNearbySection } from "./nearbySection.ts";
import { formatAverageWalk, formatWalk } from "./walkTimes.ts";
import type { TravelPlanner } from "./classTravel.ts";
import { buildClassTravel } from "./classTravelSection.ts";
import { buildReviewsSection, type ReviewsServices } from "./reviewsSection.ts";
import { icon, linkOut, withIcon } from "./icons.ts";

/** What the buttons in a building's details do. */
export interface BuildingActions {
  isSaved: (buildingId: string) => boolean;
  /** Saves or un-saves; resolves to whether it's saved afterward (unchanged if the person isn't signed in). */
  onToggleSave: (building: BuildingWithDetails) => Promise<boolean>;
  /** The signed-in person's classes, for walking times. */
  myClasses: () => CampusClass[];
  /** Places around campus, for the Nearby list. */
  nearbyPlaces: () => NearbyPlace[];
  /** Marks places on the map around the apartment that's open. */
  markPlaces: (places: NearbyPlace[]) => void;
  /** Times and routes to the person's classes by every way of travel; left out in tests that don't need it. */
  travel?: TravelPlanner;
  /** Reading and writing reviews; left out in tests that don't need it. */
  reviews?: ReviewsServices;
  /** The person's roommate group shortlist; left out in tests that don't need it. */
  shortlist?: {
    /** null when not in a group. */
    state(buildingId: string): "can-add" | "added" | null;
    add(building: BuildingWithDetails): Promise<void>;
  };
  /** The person's own costs for a saved apartment (or the estimates); left out in tests that don't need it. */
  costsFor?: (buildingId: string) => CostAdjustments;
  /** Sharing in one of the person's chats; left out in tests that don't need it. */
  shareInChat?: {
    /** The chats it can go to (none when signed out): key, name, and whether it's a group or one-on-one chat. */
    targets(): { key: string; name: string; kind: "group" | "direct" }[];
    share(building: BuildingWithDetails, chatKey: string): Promise<void>;
  };
}

/**
 * An apartment building's details for the side panel: its important facts, a button to its own
 * website, a Save button (which also adds it to Compare), and its floor plans when a landlord page
 * lists them.
 */
export function buildBuildingDetails(building: BuildingWithDetails, actions: BuildingActions): HTMLElement {
  const details = document.createElement("div");
  details.className = "building-details";

  const link = buildingLink(building);
  const summary = document.createElement("div");
  summary.className = "apartment-details";

  const title = document.createElement("h3");
  title.textContent = building.name;
  const rent = document.createElement("div");
  rent.className = "apartment-details__rent";
  rent.textContent = startingRent(building) ?? "Price not added yet";
  // The name and price on a navy band under the photo, the panel's one block of color.
  const hero = document.createElement("div");
  hero.className = "apartment-details__hero";
  hero.append(title, rent);
  summary.append(hero);
  const classes = actions.myClasses();
  summary.append(buildStatRow(building, classes));
  // Rent plus a share of typical utilities, for comparing fairly (src/trueCost.ts).
  const cost = trueCostOfPlans(building.listing?.floorPlans ?? [], actions.costsFor?.(building.id));
  if (cost) {
    summary.append(buildTrueCost(cost, "From about"));
  }
  const leaseStatus = describeLeaseStatus(building.listing);
  if (leaseStatus) {
    const availability = document.createElement("div");
    availability.className = "building-details__availability";
    availability.dataset.status = isFullyLeased(building.listing) ? "leased" : "open";
    availability.textContent = leaseStatus;
    summary.append(availability);
  }

  const facts = document.createElement("ul");
  facts.className = "building-details__facts";
  // The walk is in the stat row, so the facts skip it.
  for (const fact of buildingFacts(building, true)) {
    const item = document.createElement("li");
    item.textContent = fact;
    facts.append(item);
  }
  summary.append(facts);
  // What the landlord's page says the building has, as tags (src/amenities.ts).
  const amenities = building.listing?.amenities ?? [];
  if (amenities.length) {
    const tags = document.createElement("ul");
    tags.className = "building-details__amenities";
    tags.setAttribute("aria-label", "Amenities");
    for (const label of amenityLabels(amenities)) {
      const tag = document.createElement("li");
      tag.textContent = label;
      tags.append(tag);
    }
    summary.append(tags);
  }

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "building-details__save";
  const showSaved = (saved: boolean) => {
    withIcon(saveButton, "star", saved ? "Saved" : "Save", { filled: saved });
    saveButton.setAttribute("aria-pressed", String(saved));
  };
  showSaved(actions.isSaved(building.id));
  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    try {
      showSaved(await actions.onToggleSave(building));
    } finally {
      saveButton.disabled = false;
    }
  });

  const buttons = document.createElement("div");
  buttons.className = "building-details__buttons";
  const websiteButton = document.createElement("a");
  websiteButton.className = "building-details__website";
  websiteButton.href = link.url;
  websiteButton.target = "_blank";
  websiteButton.rel = "noopener";
  linkOut(websiteButton, link.label);
  buttons.append(websiteButton, saveButton);
  const shortlistState = actions.shortlist?.state(building.id) ?? null;
  if (actions.shortlist && shortlistState) {
    const shortlist = actions.shortlist;
    const shortlistButton = document.createElement("button");
    shortlistButton.type = "button";
    shortlistButton.className = "secondary-button building-details__shortlist";
    const showAdded = () => {
      withIcon(shortlistButton, "check", "On the group shortlist");
      shortlistButton.disabled = true;
    };
    if (shortlistState === "added") {
      showAdded();
    } else {
      shortlistButton.textContent = "+ Add to group shortlist";
      shortlistButton.addEventListener("click", async () => {
        shortlistButton.disabled = true;
        try {
          await shortlist.add(building);
          showAdded();
        } catch {
          shortlistButton.disabled = false;
          shortlistButton.textContent = "Couldn't add it. Try again";
        }
      });
    }
    buttons.append(shortlistButton);
  }
  if (actions.shareInChat && actions.shareInChat.targets().length > 0) {
    buttons.append(...shareInChatButton(building, actions.shareInChat));
  }
  // The buttons go above the floor plans, so a long table can't push them out of sight.
  if (building.photo) {
    details.append(buildPhoto(building.photo, building.name));
  }
  details.append(summary, buttons, buildStreetViewLink(streetViewUrl(building)));
  if (classes.length && actions.travel) {
    details.append(buildClassTravel(building, classes, actions.travel));
  }
  if (actions.reviews) {
    details.append(buildReviewsSection(building, actions.reviews));
  }
  if (actions.nearbyPlaces().length) {
    details.append(buildNearbySection(building, actions.nearbyPlaces(), actions.markPlaces));
  }
  if (building.listing) {
    details.append(buildFloorPlans(building.listing));
  }
  return details;
}

/** A street-level photo with its required credit; it removes itself if the photo can't load. */
/** A street-level photo with its credit; when it can't load, it's removed, or handed to `onMissing` to replace. */
export function buildPhoto(photo: BuildingPhoto, buildingName: string, onMissing: (figure: HTMLElement) => void = (figure) => figure.remove()): HTMLElement {
  const figure = document.createElement("figure");
  figure.className = "building-details__photo";
  const image = document.createElement("img");
  image.alt = `Street-level photo of ${buildingName}`;
  image.addEventListener("error", () => onMissing(figure));
  const caption = document.createElement("figcaption");
  const credit = document.createElement("a");
  credit.href = photoPageUrl(photo);
  credit.target = "_blank";
  credit.rel = "noopener";
  credit.textContent = photoCredit(photo);
  caption.append(credit, " (CC BY-SA)");
  figure.append(image, caption);
  void loadPhotoAddress(photo).then((address) => {
    if (address) {
      image.src = address;
    } else {
      onMissing(figure);
    }
  });
  return figure;
}

export function buildStreetViewLink(url: string): HTMLAnchorElement {
  const link = document.createElement("a");
  link.className = "building-details__street-view";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  linkOut(link, "Street View");
  return link;
}

/** "From $900/bed" from the landlord's floor plans, or the hand-entered range. */
function startingRent(building: BuildingWithDetails): string | null {
  const perBed = rentPerBedRange(building.listing);
  return perBed ? `From ${formatPerBed(perBed.min, null)}` : formatRentRange(building.details);
}

/** A table of the building's floor plans, with where and when the prices were read. */
function buildFloorPlans(listing: BuildingListing): HTMLElement {
  const section = document.createElement("div");
  section.className = "floor-plans";
  const table = document.createElement("table");
  // Most buildings lease every layout for the same term, so say it once instead of in every row.
  const terms = new Set(listing.floorPlans.map((plan) => plan.available));
  const sharedTerm = terms.size === 1 ? [...terms][0] : null;
  // Many pages don't list square feet; skip the column rather than fill it with dashes.
  const showSquareFeet = listing.floorPlans.some((plan) => plan.squareFeetMin !== null);
  const caption = document.createElement("caption");
  caption.textContent = sharedTerm ? `Floor plans · available ${sharedTerm}` : "Floor plans";
  const headings = document.createElement("tr");
  // A column is only worth showing when the plans differ; otherwise the caption says it, or the page doesn't.
  const showAvailable = !sharedTerm && listing.floorPlans.some((plan) => plan.available !== null);
  for (const heading of ["Layout", ...(showSquareFeet ? ["Sq ft"] : []), "Rent", ...(showAvailable ? ["Available"] : [])]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = heading;
    headings.append(cell);
  }
  table.append(caption, headings);
  for (const plan of listing.floorPlans) {
    const row = document.createElement("tr");
    const values = [
      formatLayout(plan),
      ...(showSquareFeet ? [formatSquareFeet(plan)] : []),
      formatPerBed(plan.rentPerBedMin, plan.rentPerBedMax),
    ];
    for (const value of showAvailable ? [...values, plan.available ?? "—"] : values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    table.append(row);
  }

  const source = document.createElement("p");
  source.className = "floor-plans__source";
  const link = document.createElement("a");
  link.textContent = listing.landlord;
  if (isWebLink(listing.url)) {
    linkOut(link, listing.landlord);
    link.href = listing.url;
    link.target = "_blank";
    link.rel = "noopener";
  }
  source.append("From ", link, `, checked ${formatCheckedOn(listing.checkedOn)}. Prices change; confirm with the landlord.`);
  section.append(table, source);
  return section;
}


/** "Avg walk to your classes: 11 min"; each class's walk, bike, drive, and bus times are in Getting to your classes. */
/**
 * The apartment's key numbers right under its name, each a big number with a small label (like
 * Zillow's facts row): the cheapest rent per bed, the bedroom range, the walk to the person's classes
 * (or the Main Quad), and how many layouts are still open. Anything unknown is left out.
 */
function buildStatRow(building: BuildingWithDetails, classes: CampusClass[]): HTMLElement {
  const row = document.createElement("dl");
  row.className = "stat-row";
  const add = (kind: string, value: string, label: string) => {
    const stat = document.createElement("div");
    stat.className = "stat";
    stat.dataset.stat = kind;
    const term = document.createElement("dt");
    term.textContent = label;
    const number = document.createElement("dd");
    number.textContent = value;
    stat.append(number, term);
    row.append(stat);
  };
  const plans = building.listing?.floorPlans ?? [];
  const lowest = rentPerBedRange(building.listing)?.min ?? building.details.rentPerPersonFrom ?? null;
  if (lowest !== null) {
    add("rent", formatDollars(lowest), "per bed");
  }
  const bedrooms = plans.map((plan) => plan.bedrooms).filter((count): count is number => count !== null && count !== undefined);
  if (bedrooms.length) {
    const name = (count: number) => (count === 0 ? "Studio" : String(count));
    const [fewest, most] = [Math.min(...bedrooms), Math.max(...bedrooms)];
    add("beds", fewest === most ? name(fewest) : `${name(fewest)}–${name(most)}`, "beds");
  }
  add(
    "walk",
    classes.length ? (formatAverageWalk(building, classes) ?? "—") : formatWalk(building, MAIN_QUAD),
    classes.length ? "to your classes" : "to the Quad",
  );
  if (plans.length) {
    add("open", `${plans.filter((plan) => !isLeased(plan)).length} of ${plans.length}`, "layouts open");
  }
  return row;
}

/**
 * The short facts listed under a building's name, skipping anything we don't know. The walk to the
 * Main Quad stands in for "campus" until the person adds their own classes.
 */
export function buildingFacts(building: BuildingWithDetails, hasClasses = false): string[] {
  const { details } = building;
  const floors = building.floors ? `${building.floors} floor${building.floors === 1 ? "" : "s"}` : null;
  const facts = [
    building.address || null,
    details.bedrooms ?? null,
    [building.landlord === building.name ? null : building.landlord, floors].filter(Boolean).join(" · ") || null,
    hasClasses ? null : `${formatWalk(building, MAIN_QUAD)} walk to the Main Quad`,
    details.furnished ? `Furnished: ${details.furnished}` : null,
    details.utilities ? `Utilities: ${details.utilities}` : null,
    details.pets ? `Pets: ${details.pets}` : null,
    details.notes ?? null,
    details.checkedOn ? `Details checked ${details.checkedOn}` : null,
  ];
  return facts.filter((fact): fact is string => fact !== null);
}


type ShareInChat = NonNullable<BuildingActions["shareInChat"]>;

/**
 * Shares the apartment as a card in one of the person's chats: straight into their only chat, or, with
 * more than one, from a pop-up (like the sign-in one) listing each chat with a badge and its kind.
 */
function shareInChatButton(building: BuildingWithDetails, chat: ShareInChat): HTMLElement[] {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary-button building-details__share";
  button.textContent = "Share in chat";
  button.setAttribute("aria-haspopup", "dialog");

  async function shareTo(key: string): Promise<void> {
    button.disabled = true;
    try {
      await chat.share(building, key);
      withIcon(button, "check", "Shared in chat");
    } catch {
      button.textContent = "Couldn't share it. Try again";
    }
    button.disabled = false;
  }

  button.addEventListener("click", () => {
    const targets = chat.targets();
    if (targets.length === 1) {
      void shareTo(targets[0].key);
    } else if (targets.length > 1) {
      openSharePopUp(building, targets, (key) => void shareTo(key), button);
    }
  });
  return [button];
}

/** The pop-up for picking a chat; it closes on a pick, the close button, Esc, or a click outside it, and gives focus back. */
function openSharePopUp(building: BuildingWithDetails, targets: ReturnType<ShareInChat["targets"]>, onPick: (key: string) => void, opener: HTMLElement): void {
  const dialog = document.createElement("dialog");
  dialog.className = "share-dialog";
  dialog.setAttribute("aria-labelledby", "share-dialog-title");
  const header = document.createElement("div");
  header.className = "share-dialog__header";
  const heading = document.createElement("h2");
  heading.id = "share-dialog-title";
  heading.textContent = `Share ${building.name}`;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "share-dialog__close";
  close.setAttribute("aria-label", "Close");
  close.append(icon("x"));
  header.append(heading, close);
  const address = document.createElement("p");
  address.className = "share-dialog__address";
  address.textContent = building.address;
  const list = document.createElement("ul");
  list.className = "share-dialog__list";
  list.append(
    ...targets.map((target) => {
      const item = document.createElement("li");
      const option = document.createElement("button");
      option.type = "button";
      option.className = "share-dialog__option";
      option.dataset.kind = target.kind;
      const badge = document.createElement("span");
      badge.className = "share-dialog__badge";
      if (target.kind === "group") {
        badge.append(icon("users"));
      } else {
        badge.textContent = target.name.charAt(0).toUpperCase();
      }
      const name = document.createElement("span");
      name.className = "share-dialog__name";
      name.textContent = target.name;
      const kind = document.createElement("span");
      kind.className = "share-dialog__kind";
      kind.textContent = target.kind === "group" ? "Group chat" : "Direct message";
      option.append(badge, name, kind);
      option.addEventListener("click", () => {
        finish();
        onPick(target.key);
      });
      item.append(option);
      return item;
    }),
  );
  dialog.append(header, address, list);

  function finish(): void {
    if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
    dialog.remove();
    opener.focus();
  }
  close.addEventListener("click", finish);
  // Esc closes the pop-up; so does a click on the dimmed page around it.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    finish();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      finish();
    }
  });

  document.body.append(dialog);
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}
