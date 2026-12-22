// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { EventoCalendario } from "./calendarReminder";
import { ErroLembrete, criarLembrete, idsNaAgenda, type CalendarDeps } from "./googleCalendarApi";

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
    const d = deps([json({}, 409), json({ id: EVENTO.id, status: "confirmed", reminders: EVENTO.reminders })]);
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

  it("falha com falhou/401 se o 401 se repete depois da renovação", async () => {
    const d = deps([new Response(null, { status: 401 }), new Response(null, { status: 401 })]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).rejects.toMatchObject({ motivo: "falhou", status: 401 });
    expect(d.fetch).toHaveBeenCalledTimes(2);
  });

  it("descarta o token e avisa sem-escopo num 403 insufficientPermissions", async () => {
    const corpo = { error: { code: 403, status: "PERMISSION_DENIED", errors: [{ reason: "insufficientPermissions" }] } };
    const d = deps([json(corpo, 403)]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).rejects.toMatchObject({ motivo: "sem-escopo", status: 403 });
    expect(d.descartarToken).toHaveBeenCalledTimes(1);
  });

  it("mantém falhou em outros 403", async () => {
    const d = deps([json({ error: { errors: [{ reason: "forbidden" }] } }, 403)]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).rejects.toMatchObject({ motivo: "falhou", status: 403 });
    expect(d.descartarToken).not.toHaveBeenCalled();
  });

  it("ajusta o lembrete de quem entrou por convite quando difere do esperado", async () => {
    const d = deps([
      json({}, 409),
      json({ id: EVENTO.id, status: "confirmed", reminders: { useDefault: true } }),
      json({ id: EVENTO.id }),
    ]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).resolves.toBe("ja-existia");
    const patch = chamada(d, 2);
    expect(patch.url).toBe(`${API}/${EVENTO.id}?sendUpdates=none`);
    expect(patch.metodo).toBe("PATCH");
    expect(patch.corpo).toEqual({ reminders: EVENTO.reminders });
  });

  it("falha se o PATCH do lembrete não der certo", async () => {
    const d = deps([json({}, 409), json({ status: "confirmed" }), new Response(null, { status: 500 })]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).rejects.toMatchObject({ motivo: "falhou", status: 500 });
  });

  it("não faz PATCH quando o lembrete já é o esperado, em qualquer ordem de chaves", async () => {
    const d = deps([
      json({}, 409),
      json({ status: "confirmed", reminders: { overrides: [{ minutes: 40, method: "popup" }], useDefault: false } }),
    ]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).resolves.toBe("ja-existia");
    expect(d.fetch).toHaveBeenCalledTimes(2);
  });
});

describe("idsNaAgenda", () => {
  it("lista o intervalo com um dia de folga e ignora os apagados", async () => {
    const d = deps([json({ items: [{ id: "x1", status: "confirmed" }, { id: "x2", status: "cancelled" }, {}] })]);
    expect(await idsNaAgenda("2027-01-02", "2027-01-05", d)).toEqual(new Set(["x1"]));

    const { url, metodo, headers } = chamada(d, 0);
    const busca = new URL(url).searchParams;
    expect(url.startsWith(`${API}?`)).toBe(true);
    expect(metodo).toBe("GET");
    expect(headers.Authorization).toBe("Bearer t1");
    expect(busca.get("timeMin")).toBe("2027-01-01T00:00:00.000Z");
    expect(busca.get("timeMax")).toBe("2027-01-07T00:00:00.000Z");
    expect(busca.get("fields")).toBe("items(id,status),nextPageToken");
  });

  it("segue as páginas", async () => {
    const d = deps([json({ items: [{ id: "x1" }], nextPageToken: "p2" }), json({ items: [{ id: "x2" }] })]);
    expect(await idsNaAgenda("2027-01-02", "2027-01-02", d)).toEqual(new Set(["x1", "x2"]));
    expect(new URL(chamada(d, 1).url).searchParams.get("pageToken")).toBe("p2");
  });

  it("erro da API: lança", async () => {
    await expect(idsNaAgenda("2027-01-02", "2027-01-02", deps([new Response(null, { status: 500 })]))).rejects.toThrow(
      ErroLembrete,
    );
  });
});
