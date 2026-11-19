import { type BuildingWithDetails, buildingLink, formatRentRange, isWebLink, streetViewUrl } from "./apartmentBuilding.ts";
import { type BuildingPhoto, loadPhotoAddress, photoCredit, photoPageUrl } from "./buildingPhoto.ts";
import { MAIN_QUAD } from "./distance.ts";
import { type BuildingListing, describeLeaseStatus, formatCheckedOn, formatLayout, formatPerBed, formatSquareFeet, isFullyLeased, rentPerBedRange } from "./listings.ts";
import type { CampusClass } from "./myClasses.ts";
import type { ApartmentNeeds } from "./apartmentNeeds.ts";
import { buildingRating } from "./apartmentRating.ts";
import type { NearbyPlace } from "./nearbyPlaces.ts";
import { buildNearbySection } from "./nearbySection.ts";
import { formatAverageWalk, formatWalk } from "./walkTimes.ts";
import type { TravelPlanner } from "./classTravel.ts";
import { buildClassTravel } from "./classTravelSection.ts";
import { buildReviewsSection, type ReviewsServices } from "./reviewsSection.ts";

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
  /** What the person is looking for, for "Fit for you"; left out in tests that don't need it. */
  fit?: {
    needs(): ApartmentNeeds;
    /** Opens the Search tab, where they choose what they're looking for. */
    onChooseNeeds(): void;
  };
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
  summary.append(title, rent);
  if (actions.fit) {
    summary.append(buildFitForYou(building, actions.fit, actions.myClasses()));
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
  const classes = actions.myClasses();
  for (const fact of buildingFacts(building, classes.length > 0)) {
    const item = document.createElement("li");
    item.textContent = fact;
    facts.append(item);
  }
  summary.append(facts);
  if (classes.length) {
    summary.append(buildClassWalks(building, classes));
  }

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "building-details__save";
  const showSaved = (saved: boolean) => {
    saveButton.textContent = saved ? "★ Saved" : "☆ Save";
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
  websiteButton.textContent = link.label;
  buttons.append(websiteButton, saveButton);
  const shortlistState = actions.shortlist?.state(building.id) ?? null;
  if (actions.shortlist && shortlistState) {
    const shortlist = actions.shortlist;
    const shortlistButton = document.createElement("button");
    shortlistButton.type = "button";
    shortlistButton.className = "secondary-button building-details__shortlist";
    const showAdded = () => {
      shortlistButton.textContent = "✓ On the group shortlist";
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
function buildPhoto(photo: BuildingPhoto, buildingName: string): HTMLElement {
  const figure = document.createElement("figure");
  figure.className = "building-details__photo";
  const image = document.createElement("img");
  image.alt = `Street-level photo of ${buildingName}`;
  image.addEventListener("error", () => figure.remove());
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
      figure.remove();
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
  link.textContent = "Street View ↗";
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
  link.textContent = `${listing.landlord} ↗`;
  if (isWebLink(listing.url)) {
    link.href = listing.url;
    link.target = "_blank";
    link.rel = "noopener";
  }
  source.append("From ", link, `, checked ${formatCheckedOn(listing.checkedOn)}. Prices change; confirm with the landlord.`);
  section.append(table, source);
  return section;
}


/** "Avg walk to your classes: 11 min"; each class's walk, bike, drive, and bus times are in Getting to your classes. */
function buildClassWalks(building: BuildingWithDetails, classes: CampusClass[]): HTMLElement {
  const average = document.createElement("p");
  average.className = "building-details__walks";
  const averageText = document.createElement("strong");
  averageText.textContent = `Avg walk to your classes: ${formatAverageWalk(building, classes)}`;
  average.append(averageText);
  return average;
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

/** A people icon, for a group chat's badge in the share pop-up. */
const GROUP_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.8 3.5 2.8 3.5 5.6" /></svg>';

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
      button.textContent = "✓ Shared in chat";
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

/** The pop-up for picking a chat; it closes on a pick, ✕, Esc, or a click outside it, and gives focus back. */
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
  close.textContent = "✕";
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
        badge.innerHTML = GROUP_ICON;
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

/**
 * "Fit for you": how well the apartment fits what the person is looking for, out of 10, with what
 * matches (✓), what doesn't (✗), and what we have no data for (?), from the same checks as Compare.
 * Before they've chosen anything, a link to the Search tab to choose.
 */
function buildFitForYou(building: BuildingWithDetails, fit: NonNullable<BuildingActions["fit"]>, classes: CampusClass[]): HTMLElement {
  const box = document.createElement("div");
  box.className = "fit-for-you";
  const rating = buildingRating(building, fit.needs(), classes);
  if (!rating) {
    box.classList.add("fit-for-you--empty");
    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = "link-button";
    choose.textContent = "Choose what you're looking for";
    choose.addEventListener("click", () => fit.onChooseNeeds());
    box.append(choose, " to see how well it fits");
    return box;
  }
  box.dataset.level = rating.score === null ? "unknown" : rating.score >= 8 ? "high" : rating.score >= 5 ? "mid" : "low";
  const score = document.createElement("div");
  score.className = "fit-for-you__score";
  const number = document.createElement("strong");
  number.textContent = rating.score === null ? "?" : String(rating.score);
  const outOf = document.createElement("span");
  outOf.textContent = "/10";
  score.append(number, outOf);
  const label = document.createElement("span");
  label.className = "fit-for-you__label";
  label.textContent = "Fit for you";
  const list = document.createElement("ul");
  list.className = "fit-for-you__checks";
  const add = (texts: string[], kind: string, mark: string) => {
    for (const text of texts) {
      const item = document.createElement("li");
      item.className = kind;
      item.textContent = `${mark} ${text}`;
      list.append(item);
    }
  };
  add(rating.met, "met", "✓");
  add(rating.missed, "missed", "✗");
  add(rating.unknown, "unknown", "?");
  const words = document.createElement("div");
  words.className = "fit-for-you__words";
  words.append(label, list);
  box.append(score, words);
  return box;
}
