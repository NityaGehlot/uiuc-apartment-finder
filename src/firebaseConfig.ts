import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

/**
 * The app's Firebase project. These values are not secrets: Firebase expects them to be visible in
 * every visitor's browser. Who may read or change data is decided by the security rules in
 * firestore.rules, which run on Firebase's servers.
 */
const firebaseConfig = {
  apiKey: "AIzaSyCaSyMovzY1TfnhRE31NzvkR2dGENphJuw",
  authDomain: "uiuc-apartment-finder.firebaseapp.com",
  projectId: "uiuc-apartment-finder",
  storageBucket: "uiuc-apartment-finder.firebasestorage.app",
  messagingSenderId: "818663526043",
  appId: "1:818663526043:web:aef7dec8486cae28e2003e",
};

/**
 * Set only by the two-user test (npm run test:two-users), which runs the app against Firebase's
 * practice copy on this computer. Firebase never connects a "demo-" project to its real servers.
 */
const isPractice = import.meta.env.VITE_PRACTICE === "yes";
const practiceConfig = { apiKey: "practice", projectId: "demo-apartment-finder" };

const firebaseApp = initializeApp(isPractice ? practiceConfig : firebaseConfig);
export const auth = getAuth(firebaseApp);
export const database = getFirestore(firebaseApp);

if (isPractice) {
  // The ports are in firebase.json. The warning banner would cover the tabs on a phone.
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(database, "127.0.0.1", 8080);
}
