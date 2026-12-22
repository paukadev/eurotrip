import type { EventoCalendario } from "./calendarReminder";
import { descartarToken, obterToken } from "./googleToken";

const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export type MotivoLembrete = "sem-acesso" | "sem-escopo" | "falhou";
export type ResultadoLembrete = "criado" | "ja-existia";

export class ErroLembrete extends Error {
  constructor(
    public motivo: MotivoLembrete,
    public status?: number,
  ) {
    super(motivo === "sem-acesso" ? "Conta sem acesso." : `O Google Calendar respondeu ${status ?? "?"}.`);
    this.name = "ErroLembrete";
  }
}

export interface CalendarDeps {
  fetch: typeof fetch;
  obterToken: () => Promise<string>;
  descartarToken: () => void;
}

function depsPadrao(): CalendarDeps {
  return { fetch: (...args) => fetch(...args), obterToken, descartarToken };
}

/** Chama a API com o token; um 401 renova o token e repete uma única vez. Não lança por status. */
async function chamar(deps: CalendarDeps, url: string, metodo: string, corpo?: unknown): Promise<Response> {
  const tentar = async () =>
    deps.fetch(url, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${await deps.obterToken()}`,
        ...(corpo === undefined ? {} : { "Content-Type": "application/json; charset=UTF-8" }),
      },
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    });
  let resposta = await tentar();
  if (resposta.status === 401) {
    deps.descartarToken();
    resposta = await tentar();
  }
  if (resposta.status === 403 && (await semEscopo(resposta))) {
    deps.descartarToken();
    throw new ErroLembrete("sem-escopo", 403);
  }
  return resposta;
}

/** O consentimento parcial deixa o token sem o escopo da agenda: o Google responde 403 insufficientPermissions. */
async function semEscopo(resposta: Response): Promise<boolean> {
  try {
    const corpo = (await resposta.clone().json()) as { error?: { errors?: { reason?: string }[] } };
    return corpo.error?.errors?.[0]?.reason === "insufficientPermissions";
  } catch {
    return false;
  }
}

function iguais(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ca = Object.keys(a);
  const cb = Object.keys(b);
  return (
    ca.length === cb.length &&
    ca.every((chave) => chave in b && iguais((a as Record<string, unknown>)[chave], (b as Record<string, unknown>)[chave]))
  );
}

/**
 * Cria o evento na agenda principal de quem está logado, convidando os outros e-mails.
 * O id fixo do evento evita duplicatas: um 409 vira "ja-existia", ou reativa o evento que
 * a pessoa apagou antes (o Google guarda o id com status "cancelled").
 */
export async function criarLembrete(
  evento: EventoCalendario,
  convidados: string[],
  emailProprio: string,
  deps: CalendarDeps = depsPadrao(),
): Promise<ResultadoLembrete> {
  const proprio = emailProprio.trim().toLowerCase();
  const attendees = convidados.filter((email) => email !== proprio).map((email) => ({ email }));
  const corpo = attendees.length > 0 ? { ...evento, attendees } : { ...evento };

  const insert = await chamar(deps, `${API}?sendUpdates=all`, "POST", corpo);
  if (insert.ok) return "criado";
  if (insert.status !== 409) throw new ErroLembrete("falhou", insert.status);

  const url = `${API}/${encodeURIComponent(evento.id)}`;
  const atual = await chamar(deps, url, "GET");
  if (!atual.ok) throw new ErroLembrete("falhou", atual.status);
  const { status, reminders } = (await atual.json()) as { status?: unknown; reminders?: unknown };
  if (status !== "cancelled") {
    // O lembrete é por pessoa: quem entrou por convite recebe a cópia com o aviso padrão.
    if (!iguais(reminders, evento.reminders)) {
      const ajuste = await chamar(deps, `${url}?sendUpdates=none`, "PATCH", { reminders: evento.reminders });
      if (!ajuste.ok) throw new ErroLembrete("falhou", ajuste.status);
    }
    return "ja-existia";
  }

  const patch = await chamar(deps, `${url}?sendUpdates=all`, "PATCH", { ...corpo, status: "confirmed" });
  if (!patch.ok) throw new ErroLembrete("falhou", patch.status);
  return "criado";
}

const DIA_MS = 24 * 60 * 60 * 1000;

/** "AAAA-MM-DD" deslocado `dias` dias, como início do dia em UTC (RFC 3339). */
function limite(dataIso: string, dias: number): string {
  return new Date(Date.parse(`${dataIso}T00:00:00Z`) + dias * DIA_MS).toISOString();
}

/**
 * Ids dos eventos que já estão na agenda principal entre duas datas ("AAAA-MM-DD"), com
 * um dia de folga de cada lado para cobrir o fuso. Eventos apagados não vêm. Só chame com
 * token válido: sem ele, `obterToken` abriria a janela do Google fora de um toque.
 */
export async function idsNaAgenda(inicio: string, fim: string, deps: CalendarDeps = depsPadrao()): Promise<Set<string>> {
  const ids = new Set<string>();
  let pagina: string | undefined;
  do {
    const busca = new URLSearchParams({
      timeMin: limite(inicio, -1),
      timeMax: limite(fim, 2),
      maxResults: "2500",
      fields: "items(id,status),nextPageToken",
    });
    if (pagina) busca.set("pageToken", pagina);
    const resposta = await chamar(deps, `${API}?${busca}`, "GET");
    if (!resposta.ok) throw new ErroLembrete("falhou", resposta.status);
    const corpo = (await resposta.json()) as { items?: { id?: string; status?: string }[]; nextPageToken?: string };
    for (const item of corpo.items ?? []) {
      if (item.id && item.status !== "cancelled") ids.add(item.id);
    }
    pagina = corpo.nextPageToken;
  } while (pagina);
  return ids;
}
