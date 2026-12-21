import { initializeApp, type FirebaseOptions } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor.trim() : null;
}

export function lerConfig(env: Record<string, unknown>): FirebaseOptions | null {
  const apiKey = texto(env.VITE_FIREBASE_API_KEY);
  const authDomain = texto(env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = texto(env.VITE_FIREBASE_PROJECT_ID);
  const appId = texto(env.VITE_FIREBASE_APP_ID);
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

const config = lerConfig(import.meta.env);

export const db: Firestore | null = config ? getFirestore(initializeApp(config)) : null;
