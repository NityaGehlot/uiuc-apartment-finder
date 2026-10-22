import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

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

const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const database = getFirestore(firebaseApp);
