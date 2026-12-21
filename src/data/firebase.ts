import { initializeApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig";

export { lerConfig } from "./firebaseConfig";

export const db: Firestore | null = firebaseConfig
  ? getFirestore(initializeApp(firebaseConfig))
  : null;
