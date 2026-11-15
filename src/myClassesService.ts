import { addDoc, collection, deleteDoc, doc, type FirestoreError, onSnapshot, type Unsubscribe, updateDoc, writeBatch } from "firebase/firestore";
import type { ClassDates } from "./classFinder.ts";
import type { NewClass } from "./courseCatalog.ts";
import { database } from "./firebaseConfig.ts";
import type { CampusBuilding, CampusClass } from "./myClasses.ts";

/** A student's classes live at users/{uid}/classes/{id}; only they can see or change them. */
function classesCollection(uid: string) {
  return collection(database, "users", uid, "classes");
}

function classFields(name: string, building: Pick<CampusBuilding, "name" | "latitude" | "longitude">) {
  return { name: name.trim(), buildingName: building.name, latitude: building.latitude, longitude: building.longitude };
}

export async function addClass(uid: string, name: string, building: CampusBuilding): Promise<void> {
  await addDoc(classesCollection(uid), { ...classFields(name, building), addedAt: Date.now() });
}

/** Adds classes picked from Course Explorer (with their days, times, and rooms) in one step. */
export async function addPickedClasses(uid: string, classes: NewClass[]): Promise<void> {
  const batch = writeBatch(database);
  const now = Date.now();
  classes.forEach((picked, index) => {
    // A moment apart, so they keep the order they were picked in.
    batch.set(doc(classesCollection(uid)), { ...classFields(picked.name, picked.building), schedule: picked.schedule, addedAt: now + index });
  });
  await batch.commit();
}

/** Changes a class's name or building (it keeps its place in the list). */
export async function updateClass(uid: string, classId: string, name: string, building: CampusBuilding): Promise<void> {
  await updateDoc(doc(classesCollection(uid), classId), classFields(name, building));
}

/** Saves the dates already-added classes run, from a pasted schedule, in one step. */
export async function addClassDates(uid: string, updates: ClassDates[]): Promise<void> {
  const batch = writeBatch(database);
  for (const { classId, startDate, endDate } of updates) {
    batch.update(doc(classesCollection(uid), classId), {
      ...(startDate ? { "schedule.startDate": startDate } : {}),
      ...(endDate ? { "schedule.endDate": endDate } : {}),
    });
  }
  await batch.commit();
}

export async function removeClass(uid: string, classId: string): Promise<void> {
  await deleteDoc(doc(classesCollection(uid), classId));
}

/** Keeps a live view of someone's classes, in this browser or any other. Returns a function that stops watching. */
export function watchClasses(uid: string, onChange: (classes: CampusClass[]) => void, onError: (error: FirestoreError) => void): Unsubscribe {
  return onSnapshot(
    classesCollection(uid),
    (snapshot) => onChange(snapshot.docs.map((document) => ({ ...(document.data() as Omit<CampusClass, "id">), id: document.id }))),
    onError,
  );
}
