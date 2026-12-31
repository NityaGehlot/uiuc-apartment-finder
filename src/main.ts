// MapLibre's styles come before ours, the order the built site uses, so the app looks the same in both.
import { burstConfetti } from "./confetti.ts";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import "./livelyLook.css";
import "./home.css";
import "./skyline.css";
import "./settings.css";
import { setUpAccountPanel } from "./accountPanel.ts";
import { createSettings } from "./appSettings.ts";
import { followSky } from "./champaignSky.ts";
import { setUpSettingsPanel } from "./settingsPanel.ts";
import { changeName, currentUserId, sendPasswordReset, signOutOfAccount, usesPassword, watchAccount } from "./accountService.ts";
import { setUpBlockedPeople } from "./blockedPeoplePanel.ts";
import { createBlockingService } from "./blockingService.ts";
import { createBlockList } from "./blockList.ts";
import type { ReviewsServices } from "./reviewsSection.ts";
import { deleteReview, saveReview, watchReviews } from "./reviewsService.ts";
import { setUpAddApartmentForm } from "./addApartmentForm.ts";
import {
  type ApartmentBuilding,
  applyLandlordPages,
  applyLinkCheck,
  type BuildingDetails,
  type BuildingWithDetails,
  type LandlordPageMatch,
  type LinkCheckResult,
  mergeBuildingDetails,
} from "./apartmentBuilding.ts";
import { findMatches, hasNeeds } from "./apartmentNeeds.ts";
import { setUpApartmentSearchBox } from "./apartmentSearchBox.ts";
import { applyBuildingPhotos, type BuildingPhoto, type ChosenPhoto } from "./buildingPhoto.ts";
import { ComparisonTable } from "./comparisonTable.ts";
import { isStackedLayout, setUpDetailsPanel } from "./detailsPanel.ts";
import { applyListings, type BuildingListing } from "./listings.ts";
import { setUpMapFilter } from "./mapFilter.ts";
import { MapSwitcher } from "./mapSwitcher.ts";
import type { CampusBuilding } from "./myClasses.ts";
import { setUpMyClassesPanel } from "./myClassesPanel.ts";
import { applyPlacePhotos, type NearbyPlace } from "./nearbyPlaces.ts";
import { rentScaleOf } from "./rentBar.ts";
import { setUpNeedsPanel } from "./needsPanel.ts";
import { savedBuildingToApartment } from "./savedBuildings.ts";
import { setUpSavedBuildingsPanel } from "./savedBuildingsPanel.ts";
import { type NeighborhoodRentFeature, NO_DATA_SHADE, RENT_SHADES } from "./rentBenchmarks.ts";
import { loadSavedApartments, saveApartments } from "./savedApartments.ts";
import { setUpWalkColors, walkMinutesByBuilding } from "./walkColors.ts";
import { MAIN_QUAD, WALKING_METERS_PER_MINUTE } from "./distance.ts";
import { createWalkTimesLoader } from "./walkTimesData.ts";
import { entranceFor, onWalkTimesChange, walkInfo } from "./walkTimes.ts";
import { createTravelPlanner } from "./classTravel.ts";
import { loadBusSchedule } from "./busScheduleSource.ts";
import type { BusSchedule } from "./busPlanner.ts";
import { createBusTrips } from "./busTrips.ts";
import { createCourseCatalog } from "./courseCatalog.ts";
import { fetchRoute, fetchTravelTimes } from "./walkingRoutes.ts";
import { currentScreen, onScreenChange, setUpScreens, showScreen } from "./screens.ts";
import { type ChatAccess, setUpChatPanel } from "./chatPanel.ts";
import { createChatService } from "./chatService.ts";
import { setUpRoommatesPanel, type ShortlistAccess } from "./roommatesPanel.ts";
import { database } from "./firebaseConfig.ts";
import { createRoommatesService } from "./roommatesService.ts";
import { setUpWeekCalendar } from "./weekCalendar.ts";
import { setUpCalendarClasses } from "./calendarClassesPanel.ts";
import { addPickedClasses } from "./myClassesService.ts";
import { accountCalendarStore } from "./calendarService.ts";
import { accountNeedsStore } from "./needsService.ts";
import { setUpApartmentsSidebar } from "./apartmentsSidebar.ts";
import { mapYieldsToPage } from "./mapScrolling.ts";
import { fillIcons } from "./icons.ts";
import { setUpHome } from "./home.ts";
import { prefersLessMotion, scrollBehavior } from "./motion.ts";

// The page's own icons (navigation, close buttons), before anything else reads it.
fillIcons(document);
const settings = createSettings();
followSky(settings);
setUpScreens();
/** The Apartments screen's side panel: Search, Saved, Compare, and Add beside the map. */
const apartmentsSidebar = setUpApartmentsSidebar();

const listingsStatus = document.querySelector<HTMLElement>("#listings-status")!;
const buildingsStatus = document.querySelector<HTMLElement>("#buildings-status")!;
const addApartmentForm = document.querySelector<HTMLFormElement>("#add-apartment-form")!;

const pauseBetweenRequests = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Walking, biking, driving, and bus routes to the person's classes, for the apartment that's open. */
const travel = createTravelPlanner({
  route: (profile, from, to) => fetchRoute(profile, from, to),
  table: (profile, from, destinations) => fetchTravelTimes(profile, from, destinations),
  // MTD's schedule is only downloaded the first time someone opens an apartment with classes.
  busTrip: createBusTrips({ loadSchedule: () => loadBusSchedule(() => loadDataFile<BusSchedule>("bus-schedule.json")) }),
  walkMinutes: (from, to, routeMeters) => {
    // The app's own walk along streets when it has one, so the panel and map agree with everything else.
    const walk = walkInfo(from, to);
    return walk.estimate ? Math.round(routeMeters / WALKING_METERS_PER_MINUTE) : walk.minutes;
  },
  pause: pauseBetweenRequests,
  entrance: (from, to) => entranceFor(from, to),
});

const apartmentMap = new MapSwitcher({
  flatContainer: document.querySelector<HTMLElement>("#flat-map")!,
  threeDContainer: document.querySelector<HTMLElement>("#three-d-map")!,
  flatButton: document.querySelector<HTMLButtonElement>("#flat-map-button")!,
  threeDButton: document.querySelector<HTMLButtonElement>("#three-d-map-button")!,
  onSelect: (selection) => detailsPanel.show(selection),
  coveredWidth: () => detailsPanel.coveredWidth(),
  startMap: settings.all().startMap,
  travel,
});
/** Who's signed in, for writing reviews under their username; null when signed out. */
let reviewer: { uid: string; username: string } | null = null;
const reviews: ReviewsServices = {
  account: () => reviewer,
  watch: (buildingId, onChange, onError) =>
    watchReviews(buildingId, onChange, (error) =>
      onError(
        error.code === "permission-denied"
          ? "Reviews are blocked by the database's security rules. Publish the latest firestore.rules in the Firebase console."
          : "Couldn't load reviews. Check your connection and reload the page.",
      ),
    ),
  save: (buildingId, review) => saveReview(reviewer!.uid, reviewer!.username, buildingId, review),
  remove: (buildingId) => deleteReview(reviewer!.uid, buildingId),
  askToSignIn: (reason) => accountPanel.open(reason),
};

/** Opens the Search tab on the Apartments screen, ready to choose what you're looking for. */
function chooseNeeds(): void {
  showScreen("apartments");
  const needsForm = document.querySelector<HTMLElement>("#needs-form")!;
  apartmentsSidebar.reveal(needsForm);
  needsForm.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
}

const home = setUpHome({
  onOpenApartment: (buildingId) => {
    showScreen("apartments");
    window.scrollTo({ top: 0 });
    apartmentMap.focusBuilding(buildingId);
    revealMap();
  },
});
home.setShowing(currentScreen() === "home");
onScreenChange((screen) => home.setShowing(screen === "home"));
let lessMotion = prefersLessMotion();
settings.onChange(() => {
  if (prefersLessMotion() !== lessMotion) {
    lessMotion = !lessMotion;
    home.setReducedMotion(lessMotion);
  }
});

/** The roommate group's shortlist, set once the Roommates panel is set up below. */
let shortlistAccess: ShortlistAccess | null = null;
/** The group chat, set once the Chat panel is set up below. */
let chatAccess: ChatAccess | null = null;
const detailsPanel = setUpDetailsPanel(
  {
    isSaved: (buildingId) => savedBuildingsPanel.isSaved(buildingId),
    onToggleSave: (building) => savedBuildingsPanel.toggleSave(building),
    myClasses: () => myClassesPanel.classes(),
    nearbyPlaces: () => nearbyPlaces,
    markPlaces: (places) => apartmentMap.showNearbyPlaces(places),
    travel,
    reviews,
    // A saved apartment's true monthly cost uses the person's own costs from its Saved card.
    costsFor: (buildingId) => savedBuildingsPanel.costsFor(buildingId),
    rentScale: () => {
      const { minRentPerBed, maxRentPerBed } = needsPanel.needs();
      return rentScale && { ...rentScale, wantedFrom: minRentPerBed, wantedTo: maxRentPerBed };
    },
    shortlist: {
      state: (buildingId) => shortlistAccess?.state(buildingId) ?? null,
      add: async (building) => shortlistAccess?.add({ id: building.id, name: building.name, address: building.address }),
    },
    shareInChat: {
      targets: () => chatAccess?.shareTargets() ?? [],
      share: async (building, key) => {
        await chatAccess?.share({ id: building.id, name: building.name, address: building.address }, key);
        // Open the chat, so the card is in view and a message about it can follow.
        showScreen("chat");
      },
    },
  },
  (selection) => apartmentMap.setSelection(selection),
);

/** Brings the map into view; on phones the details panel scrolls itself into view instead. */
function revealMap(): void {
  if (!isStackedLayout()) {
    document.querySelector("#map-section")!.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  }
}

const comparisonTable = new ComparisonTable(document.querySelector<HTMLTableElement>("#comparison-table")!, document.querySelector<HTMLSelectElement>("#compare-sort")!, {
  onSelect: (apartmentId) => {
    const saved = comparedBuildings.find((building) => `saved:${building.id}` === apartmentId);
    if (saved) {
      apartmentMap.focusBuilding(saved.id);
    } else {
      apartmentMap.focusApartment(apartmentId);
    }
    revealMap();
  },
  onChooseNeeds: chooseNeeds,
  onRemove: (apartmentId) => {
    const saved = comparedBuildings.find((building) => `saved:${building.id}` === apartmentId);
    if (saved) {
      void savedBuildingsPanel.toggleSave(saved);
      return;
    }
    manualApartments = manualApartments.filter((apartment) => apartment.id !== apartmentId);
    saveApartments(manualApartments);
    showAll();
  },
  buildingFor: (buildingId) => comparedBuildings.find((building) => building.id === buildingId),
});

const accountPanel = setUpAccountPanel();
watchAccount((state) => {
  // Signing in or out changes whether the open apartment's Reviews show a form or a sign-in button.
  const uid = currentUserId();
  reviewer = state.status === "signed-in" && uid ? { uid, username: state.profile.username } : null;
  detailsPanel.refresh();
});
const blockList = createBlockList({ services: createBlockingService(database), watchAccount, currentUserId });
setUpBlockedPeople(document.querySelector<HTMLElement>("#blocked-people")!, blockList);
setUpSettingsPanel({
  settings,
  blockedPeople: { count: () => blockList.people().length, onChange: (listener) => blockList.onChange(listener) },
  account: {
    watch: watchAccount,
    changeName: async (name) => {
      await changeName(name);
      accountPanel.showName(name);
    },
    sendPasswordReset,
    usesPassword,
    signOut: signOutOfAccount,
    askToSignIn: () => accountPanel.open(),
  },
});
const roommatesService = createRoommatesService(database);
shortlistAccess = setUpRoommatesPanel(document.querySelector<HTMLElement>("#roommates-panel")!, {
  services: roommatesService,
  blockList,
  watchAccount,
  currentUserId,
  askToSignIn: (reason) => accountPanel.open(reason),
  pageAddress: () => `${location.origin}${location.pathname}`,
  onShortlistChange: (buildingIds) => {
    apartmentMap.markShortlisted(new Set(buildingIds));
    // The open apartment's "Add to group shortlist" button follows the list.
    detailsPanel.refresh();
  },
  isShowing: () => currentScreen() === "roommates",
  onScreenChange: (listener) => onScreenChange(() => listener()),
  celebrate: burstConfetti,
  onShowApartment: (buildingId) => {
    apartmentMap.focusBuilding(buildingId);
    document.querySelector("#map-section")!.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
  },
});
chatAccess = setUpChatPanel(document.querySelector<HTMLElement>("#chat-panel")!, {
  services: createChatService(database),
  blockList,
  watchMyGroup: (uid, onChange, onError) => roommatesService.watchMyGroup(uid, onChange, onError),
  watchAccount,
  currentUserId,
  askToSignIn: (reason) => accountPanel.open(reason),
  isShowing: () => currentScreen() === "chat",
  onScreenChange: (listener) => onScreenChange(() => listener()),
  openRoommates: () => showScreen("roommates"),
  onShowApartment: (buildingId) => {
    // The map is on Apartments; the Chat tab hides it.
    showScreen("apartments");
    apartmentMap.focusBuilding(buildingId);
    revealMap();
  },
  // The open apartment's Share in chat button appears once there's a group chat to share in.
  onCanShareChange: () => detailsPanel.refresh(),
});
const savedBuildingsPanel = setUpSavedBuildingsPanel({
  showOnMap: (buildingId) => {
    apartmentMap.focusBuilding(buildingId);
    revealMap();
  },
  askToSignIn: (reason) => accountPanel.open(reason),
  classes: () => myClassesPanel.classes(),
});
// The search box sits on the map, so a pick only needs to move the map.
const apartmentSearchBox = setUpApartmentSearchBox({
  onPickApartment: (building) => {
    apartmentMap.showSearchedPlace(null);
    apartmentMap.focusBuilding(building.id);
  },
  onPickCampus: (building) => apartmentMap.showSearchedPlace(building),
});
/** UIUC's courses from Course Explorer, shared by Add classes and the classes found in a Google Calendar. */
const courseCatalog = createCourseCatalog((fileName) => loadDataFile(fileName));
const myClassesPanel = setUpMyClassesPanel({
  catalog: courseCatalog,
  askToSignIn: (reason) => accountPanel.open(reason),
  onViewOnMap: (classId) => {
    apartmentMap.focusClass(classId);
    // On My classes the map sits beside the list; on a phone it's above it, so bring it into view.
    document.querySelector("#map-section")!.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
  },
});
/** Every apartment building on the map, once loaded, for matching against the person's needs. */
let allBuildings: BuildingWithDetails[] = [];
/** The cheapest and most expensive apartments' prices, for the bar under an apartment's price. */
let rentScale: ReturnType<typeof rentScaleOf> = null;
const walkColors = setUpWalkColors({ onChange: () => applyWalkColors() });
const needsPanel = setUpNeedsPanel({
  onChange: (needs) => {
    comparisonTable.showNeeds(needs);
    applyNeeds();
    detailsPanel.refreshRentBar();
  },
  onPick: (buildingId) => {
    apartmentMap.focusBuilding(buildingId);
    revealMap();
  },
});
comparisonTable.showNeeds(needsPanel.needs());
// Signed in, the needs box loads and saves the person's answers in their account, so they come back next time.
watchAccount((state) => {
  const uid = currentUserId();
  void needsPanel.useAccount(state.status === "signed-in" && uid ? accountNeedsStore(database, uid) : null);
});
/** Whether the map has zoomed to the classes since My classes opened, so it does once they've loaded. */
let classesFitted = false;
/**
 * On a phone, while the page is taller than the window, one finger over the map moves the page, so the
 * map can't trap someone trying to reach what's below it (src/mapScrolling.ts).
 */
function updateMapScrolling(): void {
  apartmentMap.setScrollFriendly(
    mapYieldsToPage({
      pageHeight: document.documentElement.scrollHeight,
      windowHeight: window.innerHeight,
      touchScreen: window.matchMedia("(pointer: coarse)").matches,
    }),
  );
}
window.addEventListener("resize", updateMapScrolling);
window.addEventListener("load", updateMapScrolling);
// The page's height changes as panels open, lists load, and screens switch.
new ResizeObserver(updateMapScrolling).observe(document.body);
// Reading the page's height lays out the new screen first, so this sees its real height.
// An apartment left open on Apartments isn't part of these screens until one is picked there.
onScreenChange((screen) => detailsPanel.setAside(screen === "classes" || screen === "roommates"));
onScreenChange(() => updateMapScrolling());
onScreenChange((screen) => {
  // A campus building found on My classes isn't something to look for on Apartments.
  apartmentMap.showSearchedPlace(null);
  // The map's box changes size between screens.
  apartmentMap.resize();
  classesFitted = screen === "classes" && myClassesPanel.classes().length > 0;
  if (classesFitted) {
    apartmentMap.showAllClasses();
  }
});
const weekCalendar = setUpWeekCalendar(
  document.querySelector<HTMLElement>("#week-calendar")!,
  (classId) => {
    apartmentMap.focusClass(classId);
    document.querySelector("#map-section")!.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
  },
  {
    askToSignIn: (reason) => accountPanel.open(reason),
    // Google Calendar part 2: the classes in an imported calendar, offered to add to My Classes and the map.
    onCalendar: (events, justImported) => void calendarClasses.calendarChanged(events, justImported),
  },
);
const calendarClasses = setUpCalendarClasses(weekCalendar.classesSlot, {
  catalog: courseCatalog,
  classes: () => myClassesPanel.classes(),
  addClasses: (classes) => addPickedClasses(currentUserId()!, classes),
});
// The imported Google Calendar is saved in the account: it shows when signed in, and hides on signing out.
watchAccount((state) => {
  const uid = currentUserId();
  void weekCalendar.useAccount(state.status === "signed-in" && uid ? accountCalendarStore(database, uid) : null);
});
weekCalendar.show([]);
myClassesPanel.onChange((classes) => {
  weekCalendar.show(classes);
  comparisonTable.showClasses(classes);
  detailsPanel.refresh();
  needsPanel.setClassesAvailable(classes.length > 0);
  walkColors.setClassesAvailable(classes.length > 0);
  apartmentMap.showClasses(classes);
  loadWalksToClasses();
  document.querySelector('#map-key .map-key__dot[data-kind="class"]')!.closest("li")!.hidden = classes.length === 0;
  applyWalkColors();
  if (currentScreen() === "classes" && !classesFitted && classes.length > 0) {
    classesFitted = true;
    apartmentMap.showAllClasses();
  }
});

/** Walks along streets worked out ahead of time; only the Main Quad's and the person's classes' are loaded. */
const walkTimes = createWalkTimesLoader((fileName) => loadDataFile(fileName));

function loadWalksToClasses(): void {
  if (allBuildings.length > 0) {
    for (const campusClass of myClassesPanel.classes()) {
      void walkTimes.load(campusClass.buildingName, campusClass, allBuildings);
    }
  }
}

// A redraw whenever new walking times arrive (batched into one frame).
let redrawQueued = false;
onWalkTimesChange(() => {
  if (redrawQueued) {
    return;
  }
  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    showAll();
    detailsPanel.refresh();
    applyWalkColors();
  });
});

/** Colors pins by their average walk to the person's classes while that switch is on. */
function applyWalkColors(): void {
  apartmentMap.markWalkColors(walkColors.isOn() ? walkMinutesByBuilding(allBuildings, myClassesPanel.classes()) : null);
  applyNeeds();
}

/** Fades pins that don't fit what the person is looking for and lists the best matches; clears both when nothing is chosen. */
function applyNeeds(): void {
  const needs = needsPanel.needs();
  if (!hasNeeds(needs) || allBuildings.length === 0) {
    apartmentMap.markNeeds(null);
    needsPanel.showResults(null);
    return;
  }
  const result = findMatches(allBuildings, needs, myClassesPanel.classes());
  apartmentMap.markNeeds(result.fits);
  needsPanel.showResults(result);
  if (walkColors.isOn()) {
    // Walk colors replace the teal "no price or bedroom info" pins, so the key shouldn't explain teal.
    document.querySelector('#map-key .map-key__dot[data-kind="no-price"]')!.closest("li")!.hidden = true;
  }
}

let manualApartments = loadSavedApartments();
let nearbyPlaces: NearbyPlace[] = [];
/** The buildings saved from the map, shown in the Compare table next to hand-added apartments. */
let comparedBuildings: BuildingWithDetails[] = [];
savedBuildingsPanel.onChange((buildings) => {
  comparedBuildings = buildings;
  apartmentMap.markSaved(new Set(buildings.map((building) => building.id)));
  showAll();
  detailsPanel.refresh();
});

function showAll(): void {
  apartmentMap.showApartments(manualApartments);
  comparisonTable.showApartments([...comparedBuildings.map((building) => savedBuildingToApartment(building, savedBuildingsPanel.costsFor(building.id))), ...manualApartments]);
}

setUpAddApartmentForm(addApartmentForm, (apartment) => {
  manualApartments = [...manualApartments, apartment];
  if (!saveApartments(manualApartments)) {
    listingsStatus.textContent = "Your browser blocked saving, so added apartments will disappear when you reload.";
  }
  showAll();
});

/** Loads a JSON file from public/data; BASE_URL keeps the path right when hosted in a subfolder. */
async function loadDataFile<T>(fileName: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${fileName}`);
  if (!response.ok) {
    throw new Error(`${fileName}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

/** Loads a data file that may not exist yet (it needs an API key to download); null when it's missing. */
async function loadOptionalDataFile<T>(fileName: string): Promise<T | null> {
  try {
    return await loadDataFile<T>(fileName);
  } catch {
    return null;
  }
}

async function loadApartmentBuildings(): Promise<void> {
  try {
    const [{ buildings }, { buildings: detailsByName }, landlordPages, linkCheck, listings, photos, chosenPhotos] = await Promise.all([
      loadDataFile<{ buildings: ApartmentBuilding[] }>("apartment-buildings.json"),
      loadDataFile<{ buildings: Record<string, BuildingDetails> }>("building-details.json"),
      loadOptionalDataFile<{ matches: Record<string, LandlordPageMatch> }>("landlord-pages.json"),
      loadOptionalDataFile<{ results: Record<string, LinkCheckResult> }>("link-check.json"),
      loadOptionalDataFile<{ listings: Record<string, BuildingListing> }>("listings.json"),
      loadOptionalDataFile<{ photos: Record<string, BuildingPhoto> }>("building-photos.json"),
      loadOptionalDataFile<{ photos: Record<string, ChosenPhoto> }>("chosen-photos.json"),
    ]);
    // Links, from least to most trusted: OpenStreetMap, then the landlord's own page, then details typed in by hand.
    const withLandlordPages = applyLandlordPages(buildings, landlordPages?.matches ?? {});
    const withLinks = applyLinkCheck(mergeBuildingDetails(withLandlordPages, detailsByName), linkCheck?.results ?? {});
    const buildingsWithDetails = applyBuildingPhotos(applyListings(withLinks, listings?.listings ?? {}), photos?.photos ?? {}, chosenPhotos?.photos ?? {});
    savedBuildingsPanel.setBuildings(buildingsWithDetails);
    apartmentSearchBox.setBuildings(buildingsWithDetails);
    apartmentMap.showBuildings(buildingsWithDetails);
    allBuildings = buildingsWithDetails;
    rentScale = rentScaleOf(buildingsWithDetails);
    home.setBuildings(buildingsWithDetails);
    void walkTimes.load("Main Quad", MAIN_QUAD, buildingsWithDetails);
    loadWalksToClasses();
    applyWalkColors();
    buildingsStatus.textContent = `${buildingsWithDetails.length} places`;
  } catch {
    buildingsStatus.textContent = "Couldn't load apartments. Reload to try again.";
    buildingsStatus.dataset.kind = "error";
    home.showError();
  }
}

async function loadNeighborhoodRents(): Promise<void> {
  const data = await loadOptionalDataFile<{ source: string; features: NeighborhoodRentFeature[] }>("census-median-rent.geojson");
  if (!data) {
    return;
  }
  const toggle = document.querySelector<HTMLInputElement>("#rent-overlay-toggle")!;
  const legend = document.querySelector<HTMLElement>("#rent-legend")!;
  const source = document.querySelector<HTMLElement>("#rent-overlay-source")!;
  legend.replaceChildren(...[...RENT_SHADES, NO_DATA_SHADE].map(buildLegendItem));
  source.textContent = `Median monthly rent paid in each neighborhood (census tract), including utilities. Source: ${data.source}. Hover over an area for its number.`;
  toggle.addEventListener("change", () => {
    apartmentMap.showNeighborhoodRents(toggle.checked ? data.features : null);
    legend.hidden = !toggle.checked;
    source.hidden = !toggle.checked;
  });
  document.querySelector<HTMLElement>("#rent-overlay-control")!.hidden = false;
}

function buildLegendItem(shade: { color: string; label: string }): HTMLElement {
  const item = document.createElement("li");
  const swatch = document.createElement("span");
  swatch.className = "rent-legend__swatch";
  swatch.style.background = shade.color;
  item.append(swatch, shade.label);
  return item;
}

async function loadClassBuildings(): Promise<void> {
  try {
    const { buildings } = await loadDataFile<{ buildings: CampusBuilding[] }>("campus-buildings.json");
    myClassesPanel.setBuildings(buildings);
    apartmentSearchBox.setCampusBuildings(buildings);
  } catch {
    const formStatus = document.querySelector<HTMLElement>("#add-class-form .form-status")!;
    formStatus.textContent = "Couldn't load the list of campus buildings. Reload the page to try again.";
    formStatus.dataset.kind = "error";
  }
}

async function loadNearbyPlaces(): Promise<void> {
  const [data, photos] = await Promise.all([
    loadOptionalDataFile<{ places: NearbyPlace[] }>("nearby-places.json"),
    // Street-level photos of the places, from `npm run fetch-place-photos`; places without one show a picture of their kind.
    loadOptionalDataFile<{ photos: Record<string, BuildingPhoto> }>("place-photos.json"),
  ]);
  nearbyPlaces = applyPlacePhotos(data?.places ?? [], photos?.photos ?? {});
  detailsPanel.refresh();
}

setUpMapFilter(localStorage, (hidden) => apartmentMap.setClassRoutesShown(!hidden.has("class")));
showAll();
void loadApartmentBuildings();
void loadNearbyPlaces();
void loadClassBuildings();
void loadNeighborhoodRents();
