import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { app } from "./firebase";
import { definirDicaDeLogin, esquecerToken } from "./googleToken";

export interface Usuario {
  email: string;
}

export function ouvirUsuario(cb: (usuario: Usuario | null) => void): () => void {
  if (!app) {
    cb(null);
    return () => {};
  }
  let anterior: string | null = null;
  return onAuthStateChanged(getAuth(app), (user) => {
    const email = user?.email ?? null;
    if (email !== anterior) esquecerToken();
    anterior = email;
    definirDicaDeLogin(email ?? undefined);
    cb(email ? { email } : null);
  });
}

/** Quem está logado neste instante, sem abrir listener (o sino do roteiro lê no toque). */
export function usuarioAtual(): Usuario | null {
  if (!app) return null;
  const email = getAuth(app).currentUser?.email;
  return email ? { email } : null;
}

export async function entrar(): Promise<void> {
  if (!app) throw new Error("Firebase não configurado.");
  await signInWithPopup(getAuth(app), new GoogleAuthProvider());
}

export async function sair(): Promise<void> {
  esquecerToken();
  if (app) await signOut(getAuth(app));
}
