import { driveConfig } from "./driveConfig";

// Escopo amplo do Drive: drive.file não enxerga a pasta compartilhada (criada fora do app) e o upload volta 404.
// calendar.events: o sino do roteiro cria o lembrete na agenda de quem tocou.
export const ESCOPOS_GOOGLE =
  "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events";

/** O script do login do Google não carregou: quase sempre falta de internet. */
export const ERRO_SCRIPT_GIS = "Não foi possível carregar o login do Google.";

const SCRIPT_GIS = "https://accounts.google.com/gsi/client";
const MARGEM_MS = 60_000;

interface RespostaToken {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  scope?: string;
}

interface ClienteToken {
  requestAccessToken(opcoes?: { prompt?: string; login_hint?: string }): void;
}

interface GoogleOAuth {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (resposta: RespostaToken) => void;
        error_callback?: (erro: { type?: string }) => void;
      }): ClienteToken;
    };
  };
}

function google(): GoogleOAuth | undefined {
  return (window as unknown as { google?: GoogleOAuth }).google;
}

type Guardado = { token: string; expiraEm: number };

// Na aba (sessionStorage): o token sobrevive ao recarregar, para o sino conferir a agenda
// sem toque; some ao fechar a aba ou ao sair. Vale no máximo 1 h, como o próprio token.
const CHAVE = "eurotrip.tokenGoogle";
const ouvintes = new Set<() => void>();

function lerDaAba(): Guardado | null {
  try {
    const salvo = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null") as Partial<Guardado> | null;
    if (salvo && typeof salvo.token === "string" && typeof salvo.expiraEm === "number" && Date.now() < salvo.expiraEm - MARGEM_MS) {
      return { token: salvo.token, expiraEm: salvo.expiraEm };
    }
  } catch {
    // aba sem sessionStorage ou valor estragado: começa sem token
  }
  return null;
}

let cache: Guardado | null = lerDaAba();

function guardar(novo: Guardado | null): void {
  cache = novo;
  try {
    if (novo) sessionStorage.setItem(CHAVE, JSON.stringify(novo));
    else sessionStorage.removeItem(CHAVE);
  } catch {
    // sem sessionStorage: fica só na memória
  }
  if (novo) ouvintes.forEach((ouvinte) => ouvinte());
}

/** Avisa quando um token novo entra no cache (login, janela do Google ou token do login). */
export function ouvirToken(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}
let dica: string | undefined;
let carregando: Promise<void> | null = null;
let pedindo: Promise<string> | null = null;

function carregarScript(): Promise<void> {
  if (google()?.accounts?.oauth2) return Promise.resolve();
  if (!carregando) {
    carregando = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_GIS;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        carregando = null;
        reject(new Error(ERRO_SCRIPT_GIS));
      };
      document.head.appendChild(script);
    });
  }
  return carregando;
}

/** Baixa o script do GIS antes do primeiro toque, para a janela do token abrir dentro do gesto. */
export function prepararToken(): void {
  void carregarScript().catch(() => {});
}

export function tokenValido(): boolean {
  return cache !== null && Date.now() < cache.expiraEm - MARGEM_MS;
}

export function descartarToken(): void {
  guardar(null);
}

export function definirDicaDeLogin(email?: string): void {
  dica = email;
}

export function esquecerToken(): void {
  guardar(null);
  dica = undefined;
  pedindo = null;
}

export async function obterToken(): Promise<string> {
  if (cache && tokenValido()) return cache.token;
  if (pedindo) return pedindo;
  const pedido: Promise<string> = pedirToken().finally(() => {
    if (pedindo === pedido) pedindo = null;
  });
  pedindo = pedido;
  return pedido;
}

async function pedirToken(): Promise<string> {
  if (!driveConfig) throw new Error("Drive não configurado.");
  const { clientId } = driveConfig;
  await carregarScript();
  const gis = google();
  if (!gis) throw new Error("Login do Google indisponível.");

  return new Promise<string>((resolve, reject) => {
    const cliente = gis.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: ESCOPOS_GOOGLE,
      callback: (resposta) => {
        if (!resposta.access_token) {
          reject(new Error(resposta.error ?? "Token do Drive não recebido."));
          return;
        }
        // O consentimento do GIS deixa desmarcar escopos: token parcial não vai para o cache.
        if (resposta.scope !== undefined) {
          const concedidos = resposta.scope.split(" ");
          if (ESCOPOS_GOOGLE.split(" ").some((escopo) => !concedidos.includes(escopo))) {
            reject(new Error("escopo_negado"));
            return;
          }
        }
        const segundos = Number(resposta.expires_in ?? 3600);
        guardar({ token: resposta.access_token, expiraEm: Date.now() + segundos * 1000 });
        resolve(resposta.access_token);
      },
      error_callback: (erro) => reject(new Error(erro.type ?? "Janela do Google fechada.")),
    });
    // prompt "": o Google só mostra o consentimento quando ainda falta concedê-lo.
    cliente.requestAccessToken({ prompt: "", login_hint: dica });
  });
}

const TOKENINFO = "https://oauth2.googleapis.com/tokeninfo";

/**
 * Guarda o token que veio do login do Firebase (que já pede os mesmos escopos), para o
 * mesmo toque seguir sem abrir a janela do GIS. Confere no Google os escopos e a validade:
 * token parcial não entra no cache. Devolve se guardou.
 */
export async function aceitarTokenDoLogin(token: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const resposta = await fetcher(`${TOKENINFO}?access_token=${encodeURIComponent(token)}`);
    if (!resposta.ok) return false;
    const info = (await resposta.json()) as { scope?: string; expires_in?: number | string };
    const concedidos = (info.scope ?? "").split(" ");
    if (ESCOPOS_GOOGLE.split(" ").some((escopo) => !concedidos.includes(escopo))) return false;
    const segundos = Number(info.expires_in ?? 0);
    if (!(segundos > 0)) return false;
    guardar({ token, expiraEm: Date.now() + segundos * 1000 });
    return true;
  } catch {
    return false;
  }
}
