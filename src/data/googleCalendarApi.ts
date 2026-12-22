import type { EventoCalendario } from "./calendarReminder";
import { descartarToken, obterToken } from "./googleToken";

const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export type MotivoLembrete = "sem-acesso" | "falhou";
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
  return resposta;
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
  const { status } = (await atual.json()) as { status?: unknown };
  if (status !== "cancelled") return "ja-existia";

  const patch = await chamar(deps, `${url}?sendUpdates=all`, "PATCH", { ...corpo, status: "confirmed" });
  if (!patch.ok) throw new ErroLembrete("falhou", patch.status);
  return "criado";
}
