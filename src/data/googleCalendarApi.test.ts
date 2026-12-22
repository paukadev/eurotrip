// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { EventoCalendario } from "./calendarReminder";
import { ErroLembrete, criarLembrete, type CalendarDeps } from "./googleCalendarApi";

type Deps = CalendarDeps & {
  fetch: ReturnType<typeof vi.fn<typeof fetch>>;
  descartarToken: ReturnType<typeof vi.fn<() => void>>;
};

function deps(respostas: Response[], tokens = ["t1", "t2"]): Deps {
  const fila = [...respostas];
  const filaTokens = [...tokens];
  return {
    fetch: vi.fn<typeof fetch>(async () => {
      const proxima = fila.shift();
      if (!proxima) throw new Error("fetch a mais");
      return proxima;
    }),
    obterToken: async () => filaTokens[0],
    descartarToken: vi.fn<() => void>(() => {
      filaTokens.shift();
    }),
  };
}

function chamada(d: Deps, indice: number) {
  const [url, init] = d.fetch.mock.calls[indice];
  const i = init as { method: string; headers: Record<string, string>; body?: string };
  return { url: String(url), metodo: i.method, headers: i.headers, corpo: i.body ? JSON.parse(i.body) : undefined };
}

const EVENTO: EventoCalendario = {
  id: "a".repeat(64),
  summary: "Castelo",
  location: "Praga",
  start: { dateTime: "2027-01-03T10:00:00", timeZone: "Europe/Berlin" },
  end: { dateTime: "2027-01-03T11:00:00", timeZone: "Europe/Berlin" },
  reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 40 }] },
};
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status });

describe("criarLembrete", () => {
  it("cria o evento na agenda principal convidando os outros autorizados", async () => {
    const d = deps([json({ id: EVENTO.id })]);
    await expect(
      criarLembrete(EVENTO, ["ana@example.com", "bia@example.com", "caio@example.com"], "Ana@Example.com", d),
    ).resolves.toBe("criado");

    const c = chamada(d, 0);
    expect(c.url).toBe(`${API}?sendUpdates=all`);
    expect(c.metodo).toBe("POST");
    expect(c.headers.Authorization).toBe("Bearer t1");
    expect(c.headers["Content-Type"]).toBe("application/json; charset=UTF-8");
    expect(c.corpo).toEqual({
      ...EVENTO,
      attendees: [{ email: "bia@example.com" }, { email: "caio@example.com" }],
    });
  });

  it("omite attendees quando não sobra ninguém para convidar", async () => {
    const d = deps([json({})]);
    await criarLembrete(EVENTO, ["ana@example.com"], "ana@example.com", d);
    expect(chamada(d, 0).corpo).not.toHaveProperty("attendees");
  });

  it("responde ja-existia quando o evento já está ativo na agenda", async () => {
    const d = deps([json({}, 409), json({ id: EVENTO.id, status: "confirmed" })]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).resolves.toBe("ja-existia");
    expect(chamada(d, 1)).toMatchObject({ url: `${API}/${EVENTO.id}`, metodo: "GET" });
  });

  it("reativa o evento apagado antes (o Google guarda o id como cancelado)", async () => {
    const d = deps([json({}, 409), json({ id: EVENTO.id, status: "cancelled" }), json({ id: EVENTO.id })]);
    await expect(criarLembrete(EVENTO, ["bia@example.com"], "ana@example.com", d)).resolves.toBe("criado");
    const patch = chamada(d, 2);
    expect(patch.url).toBe(`${API}/${EVENTO.id}?sendUpdates=all`);
    expect(patch.metodo).toBe("PATCH");
    expect(patch.corpo).toEqual({ ...EVENTO, attendees: [{ email: "bia@example.com" }], status: "confirmed" });
  });

  it("renova o token e repete uma única vez depois de um 401", async () => {
    const d = deps([new Response(null, { status: 401 }), json({})]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).resolves.toBe("criado");
    expect(d.descartarToken).toHaveBeenCalledTimes(1);
    expect(chamada(d, 1).headers.Authorization).toBe("Bearer t2");
  });

  it("falha com ErroLembrete em outros status", async () => {
    const d = deps([new Response(null, { status: 500 })]);
    const erro = await criarLembrete(EVENTO, [], "ana@example.com", d).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroLembrete);
    expect(erro).toMatchObject({ motivo: "falhou", status: 500 });
  });

  it("falha quando o GET depois do 409 não dá certo", async () => {
    const d = deps([json({}, 409), new Response(null, { status: 404 })]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).rejects.toMatchObject({ motivo: "falhou", status: 404 });
  });
});
