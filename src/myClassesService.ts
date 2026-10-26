import { addDoc, collection, deleteDoc, doc, type FirestoreError, onSnapshot, type Unsubscribe, updateDoc } from "firebase/firestore";
import { database } from "./firebaseConfig.ts";
import type { CampusBuilding, CampusClass } from "./myClasses.ts";

/** A student's classes live at users/{uid}/classes/{id}; only they can see or change them. */
function classesCollection(uid: string) {
  return collection(database, "users", uid, "classes");
}

function classFields(name: string, building: CampusBuilding) {
  return { name: name.trim(), buildingName: building.name, latitude: building.latitude, longitude: building.longitude };
}

export async function addClass(uid: string, name: string, building: CampusBuilding): Promise<void> {
  await addDoc(classesCollection(uid), { ...classFields(name, building), addedAt: Date.now() });
}

/** Changes a class's name or building (it keeps its place in the list). */
export async function updateClass(uid: string, classId: string, name: string, building: CampusBuilding): Promise<void> {
  await updateDoc(doc(classesCollection(uid), classId), classFields(name, building));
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
