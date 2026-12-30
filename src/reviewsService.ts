import { collection, deleteDoc, doc, type FirestoreError, getDoc, onSnapshot, query, setDoc, type Unsubscribe, where } from "firebase/firestore";
import { database } from "./firebaseConfig.ts";
import { buildingKey, type Review, reviewDocumentId } from "./reviews.ts";

/** Every review lives in one collection, reviews/{building key}__{uid}, so an apartment's are one query. */
const reviewsCollection = () => collection(database, "reviews");

/** Keeps an apartment's reviews live, as people post, edit, or delete them. Returns a function that stops. */
export function watchReviews(buildingId: string, onChange: (reviews: Review[]) => void, onError: (error: FirestoreError) => void): Unsubscribe {
  return onSnapshot(
    query(reviewsCollection(), where("buildingKey", "==", buildingKey(buildingId))),
    (snapshot) => onChange(snapshot.docs.map((document) => document.data() as Review)),
    onError,
  );
}

/** Posts the person's review of an apartment, or updates it, keeping when it was first written. */
export async function saveReview(uid: string, username: string, buildingId: string, review: { rating: number; text: string }): Promise<void> {
  const reference = doc(reviewsCollection(), reviewDocumentId(buildingId, uid));
  const existing = await getDoc(reference);
  const now = Date.now();
  const saved: Review = {
    buildingId,
    buildingKey: buildingKey(buildingId),
    uid,
    username,
    rating: review.rating,
    text: review.text,
    createdAt: existing.exists() ? (existing.data() as Review).createdAt : now,
    updatedAt: now,
  };
  await setDoc(reference, saved);
}

export async function deleteReview(uid: string, buildingId: string): Promise<void> {
  await deleteDoc(doc(reviewsCollection(), reviewDocumentId(buildingId, uid)));
}
