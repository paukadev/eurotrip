import { entrar, usuarioAtual } from "./auth";
import { ERRO_SCRIPT_GIS, obterToken, tokenValido } from "./googleToken";

/**
 * Abre a sessão da agenda num toque: o login (que já pede Drive e agenda) e, se o token
 * ainda faltar, a janela do Google. Os erros sobem como vieram (códigos do Firebase,
 * mensagens do GIS) para quem chama decidir o que mostrar.
 */
export async function conectarAgenda(): Promise<void> {
  if (!usuarioAtual()) await entrar();
  if (!usuarioAtual()) throw new Error("sem_usuario");
  if (!tokenValido()) await obterToken();
}

/** Falha de internet: o login do Firebase, o script do Google ou o fetch não chegaram. */
export function erroDeRede(erro: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const { code, message } = (erro ?? {}) as { code?: string; message?: string };
  return code === "auth/network-request-failed" || message === ERRO_SCRIPT_GIS || erro instanceof TypeError;
}
