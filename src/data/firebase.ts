import { initializeApp, type FirebaseApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig";

export { lerConfig } from "./firebaseConfig";

export const app: FirebaseApp | null = firebaseConfig ? initializeApp(firebaseConfig) : null;

export const db: Firestore | null = app ? getFirestore(app) : null;
