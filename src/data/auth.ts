import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { app } from "./firebase";
import { ESCOPOS_GOOGLE, aceitarTokenDoLogin, definirDicaDeLogin, esquecerToken } from "./googleToken";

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
    // Só a troca de uma conta por outra (ou a saída) esquece o token: o login guarda um token novo.
    if (anterior !== null && email !== anterior) esquecerToken();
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

/**
 * Login com Google que já pede Drive e agenda: o token de acesso vai para o cache, e o
 * mesmo toque segue sem outra janela. Se não der para guardá-lo, o app pede pela janela do GIS.
 */
export async function entrar(): Promise<void> {
  if (!app) throw new Error("Firebase não configurado.");
  const provedor = new GoogleAuthProvider();
  for (const escopo of ESCOPOS_GOOGLE.split(" ")) provedor.addScope(escopo);
  const resultado = await signInWithPopup(getAuth(app), provedor);
  const token = GoogleAuthProvider.credentialFromResult(resultado)?.accessToken;
  if (token) await aceitarTokenDoLogin(token);
}

export async function sair(): Promise<void> {
  esquecerToken();
  if (app) await signOut(getAuth(app));
}
