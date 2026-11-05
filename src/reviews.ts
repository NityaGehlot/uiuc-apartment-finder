/**
 * Reviews people write about apartments in the app, shown with their username. Anyone can read them;
 * only someone signed in can write one, one per apartment, and only they can change or delete it.
 * Stored at reviews/{building key}__{uid} (firestore.rules checks all of this).
 */
export interface Review {
  buildingId: string;
  /** The building id made safe for a database id, so the rules can match the review to its writer. */
  buildingKey: string;
  uid: string;
  username: string;
  /** 1 to 5 stars. */
  rating: number;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export const MIN_REVIEW_LENGTH = 10;
export const MAX_REVIEW_LENGTH = 1000;

/** Explains the first problem with a review before it's posted, or null when it's fine. */
export function validateReview(rating: number, text: string): string | null {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return "Pick a star rating from 1 to 5.";
  }
  const length = text.trim().length;
  if (length < MIN_REVIEW_LENGTH) {
    return `Write at least ${MIN_REVIEW_LENGTH} characters about living there.`;
  }
  if (length > MAX_REVIEW_LENGTH) {
    return `Reviews can be at most ${MAX_REVIEW_LENGTH.toLocaleString("en-US")} characters.`;
  }
  return null;
}

/** The building id made safe to use in a database id (no slashes). */
export function buildingKey(buildingId: string): string {
  return encodeURIComponent(buildingId);
}

/** One review per person per apartment: the apartment and the writer's account together. */
export function reviewDocumentId(buildingId: string, uid: string): string {
  return `${buildingKey(buildingId)}__${uid}`;
}

/** The average stars to one decimal and how many reviews, or null when there are none. */
export function averageRating(reviews: Review[]): { average: number; count: number } | null {
  if (reviews.length === 0) {
    return null;
  }
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  return { average: Math.round((total / reviews.length) * 10) / 10, count: reviews.length };
}

/** Newest first, counting edits as new. */
export function sortReviews(reviews: Review[]): Review[] {
  return [...reviews].sort((a, b) => b.updatedAt - a.updatedAt);
}

/** "★★★★☆" for 4 stars. */
export function starsText(rating: number): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

/** "Nov 5, 2026". */
export function formatReviewDate(time: number): string {
  return new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Google Maps' page for the apartment, where its Google reviews are. Copying them into the app isn't allowed, so it's a link. */
export function googleReviewsUrl(building: { name: string; address: string }): string {
  const query = [building.name, building.address].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** The name students would use: "Arbor Apartments: Walnut" → "Arbor Apartments" (drops a part after ":", " - ", or "("). */
function everydayName(name: string): string {
  return name.split(/:| - |\(/)[0].trim();
}

/** "509 E Stoughton St" → "509 E Stoughton": street words like "St" rarely appear in posts. */
function streetWithoutSuffix(address: string): string {
  return address.replace(/\s+(st|street|ave|avenue|dr|drive|rd|road|blvd|ct|court|pl|place|ln|lane)\.?$/i, "").trim();
}

/**
 * Searches of r/UIUC, where students talk about where they've lived: the building's everyday name, and
 * its landlord, where most threads are. A building known only by its address searches just the
 * landlord, since nobody posts about an address. Unquoted, so near matches count.
 */
export function redditSearches(building: { name: string; addressOnly: boolean; landlord: string | null }): { label: string; url: string }[] {
  const terms = building.addressOnly && building.landlord ? [building.landlord] : [building.addressOnly ? streetWithoutSuffix(building.name) : everydayName(building.name)];
  if (!building.addressOnly && building.landlord && building.landlord.toLowerCase() !== terms[0].toLowerCase()) {
    terms.push(building.landlord);
  }
  return terms.map((term) => ({
    label: `Search r/UIUC for "${term}" ↗`,
    url: `https://www.reddit.com/r/UIUC/search/?q=${encodeURIComponent(term)}`,
  }));
}
