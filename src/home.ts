import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import type { NeedsMatch } from "./apartmentNeeds.ts";
import { type BuildingPhoto, loadPhotoAddress } from "./buildingPhoto.ts";
import { MAIN_QUAD, straightLineMeters } from "./distance.ts";
import { icon } from "./icons.ts";
import { isFullyLeased, rentPerBedRange } from "./listings.ts";
import { buildMatchItem } from "./needsPanel.ts";
import { onWalkTimesChange, walkingMinutes } from "./walkTimes.ts";
import { prefersLessMotion } from "./motion.ts";

/** What the featured apartments are sorted by: the walk to the Main Quad, or the rent per bed. */
export type FeaturedOrder = "closest" | "lowest";

const FEATURED_COUNT = 6;
const FEATURED_SPACING_METERS = 100;

/** The best few apartments to show on Home: only ones with a photo, a price, and something still open. */
export function featuredBuildings(buildings: BuildingWithDetails[], order: FeaturedOrder, count = FEATURED_COUNT): NeedsMatch[] {
  const candidates = buildings.flatMap((building) => {
    const rentPerBed = rentPerBedRange(building.listing);
    if (!building.photo || !rentPerBed || isFullyLeased(building.listing)) {
      return [];
    }
    return [{ building, rentPerBed, walkMinutes: walkingMinutes(building, MAIN_QUAD) }];
  });
  candidates.sort((a, b) =>
    order === "closest" ? a.walkMinutes - b.walkMinutes || a.rentPerBed.min - b.rentPerBed.min : a.rentPerBed.min - b.rentPerBed.min || a.walkMinutes - b.walkMinutes,
  );
  // Next-door places have nearly the same street photo, so showing both would look like a mistake.
  const featured: NeedsMatch[] = [];
  for (const candidate of candidates) {
    if (featured.length === count) {
      break;
    }
    if (featured.every(({ building }) => straightLineMeters(building, candidate.building) >= FEATURED_SPACING_METERS)) {
      featured.push(candidate);
    }
  }
  return featured;
}

/**
 * How high a featured card rides, from 1 (highest) down toward 0. The peak moves along the row as it scrolls: it's at the
 * first card when the row is at its start and the last at its end. Cards sit lower the further they are from it.
 */
export function cardLift(index: number, scrolled: number, farthest: number, count: number): number {
  const progress = farthest > 0 ? Math.min(1, Math.max(0, scrolled / farthest)) : 0;
  const cardsAway = index - progress * (count - 1);
  return 1 / (1 + 2 * cardsAway ** 2);
}

export interface Home {
  setBuildings(buildings: BuildingWithDetails[]): void;
  /** The apartments couldn't load: hides the parts that need them and leaves the rest of the page. */
  showError(): void;
  /** Whether Home is the open screen, so the video only plays while someone can see it. */
  setShowing(showing: boolean): void;
  /** Stops the video when animations are turned off in Settings, and starts it when they're back on. */
  setReducedMotion(reduced: boolean): void;
}

interface HomeOptions {
  onOpenApartment: (buildingId: string) => void;
  photoAddress?: (photo: BuildingPhoto) => Promise<string | null>;
  reducedMotion?: boolean;
}

/** The page people land on (index.html, #home-section): the campus video, featured apartments, and what the app does. */
export function setUpHome(options: HomeOptions): Home {
  const video = document.querySelector<HTMLVideoElement>("#home-video")!;
  const videoToggle = document.querySelector<HTMLButtonElement>("#home-video-toggle")!;
  const numbers = document.querySelector<HTMLElement>("#home-numbers")!;
  const featuredSection = document.querySelector<HTMLElement>("#home-featured-section")!;
  const featuredList = document.querySelector<HTMLElement>("#home-featured")!;
  const orderButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-featured]")];

  let buildings: BuildingWithDetails[] = [];
  let order: FeaturedOrder = "closest";
  let showing = false;
  /** What the person wants; someone who turned motion off in their settings starts with the still picture. */
  let wantsVideo = !(options.reducedMotion ?? prefersLessMotion());

  function updateVideo(): void {
    if (showing && wantsVideo) {
      // A browser saving power may refuse to play; the still picture stays, and the button offers to try again.
      video.play().catch(() => {
        if (showing) {
          wantsVideo = false;
          labelToggle();
        }
      });
    } else {
      video.pause();
    }
    labelToggle();
  }

  function labelToggle(): void {
    videoToggle.setAttribute("aria-label", wantsVideo ? "Pause video" : "Play video");
    videoToggle.replaceChildren(icon(wantsVideo ? "player-pause" : "player-play"));
  }

  function liftCards(): void {
    const { scrollLeft, scrollWidth, clientWidth } = featuredList;
    const items = [...featuredList.children] as HTMLElement[];
    items.forEach((item, index) => item.style.setProperty("--lift", cardLift(index, scrollLeft, scrollWidth - clientWidth, items.length).toFixed(3)));
  }

  function showFeatured(): void {
    const matches = featuredBuildings(buildings, order);
    featuredSection.hidden = matches.length === 0;
    featuredList.replaceChildren(
      ...matches.map((match) => buildMatchItem(match, { onPick: options.onOpenApartment, photoAddress: options.photoAddress ?? loadPhotoAddress, walkTo: "quad" })),
    );
    liftCards();
  }

  featuredList.addEventListener("scroll", liftCards, { passive: true });
  videoToggle.addEventListener("click", () => {
    wantsVideo = !wantsVideo;
    updateVideo();
  });
  for (const button of orderButtons) {
    button.addEventListener("click", () => {
      order = button.dataset.featured as FeaturedOrder;
      for (const each of orderButtons) {
        each.setAttribute("aria-pressed", String(each === button));
      }
      featuredList.scrollLeft = 0;
      showFeatured();
    });
  }
  // Measured walks replace the first estimates once they load, which can change who's closest.
  onWalkTimesChange(() => {
    if (buildings.length > 0) {
      showFeatured();
    }
  });
  labelToggle();

  return {
    setBuildings(loaded) {
      buildings = loaded;
      document.querySelector("#home-count-places")!.textContent = String(loaded.length);
      document.querySelector("#home-count-prices")!.textContent = String(loaded.filter((building) => rentPerBedRange(building.listing)).length);
      showFeatured();
    },
    showError() {
      featuredSection.hidden = true;
      numbers.hidden = true;
    },
    setShowing(next) {
      if (next !== showing) {
        showing = next;
        updateVideo();
      }
    },
    setReducedMotion(reduced) {
      wantsVideo = !reduced;
      updateVideo();
    },
  };
}
