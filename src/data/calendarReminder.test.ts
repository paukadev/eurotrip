// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseCalendarDate } from "./calendar";
import { eventoDoCalendario, podeAgendar } from "./calendarReminder";

const d = (iso: string) => parseCalendarDate(iso)!;

describe("podeAgendar", () => {
  it("aceita item com data, com ou sem hora HH:MM", () => {
    expect(podeAgendar({ title: "Castelo", date: d("2027-01-03"), time: "10:00" })).toBe(true);
    expect(podeAgendar({ title: "Café", date: d("2027-01-02"), time: "9:05" })).toBe(true);
    expect(podeAgendar({ title: "Museu", date: d("2027-01-31") })).toBe(true);
  });

  it("recusa item sem data ou com hora em texto livre", () => {
    expect(podeAgendar({ title: "Algo", time: "10:00" })).toBe(false);
    expect(podeAgendar({ title: "Trem", date: d("2027-01-02"), time: "06:23 → 10:21" })).toBe(false);
    expect(podeAgendar({ title: "Trem", date: d("2027-01-02"), time: "25:00" })).toBe(false);
  });
});

describe("eventoDoCalendario", () => {
  it("monta um evento de 1h na hora do roteiro, sem converter, com aviso 40 min antes", async () => {
    const evento = await eventoDoCalendario(
      { slug: "praga", title: "Castelo", date: d("2027-01-03"), time: "10:00", location: "Praga" },
      "America/Sao_Paulo",
    );
    expect(evento).toMatchObject({
      summary: "Castelo",
      location: "Praga",
      start: { dateTime: "2027-01-03T10:00:00", timeZone: "America/Sao_Paulo" },
      end: { dateTime: "2027-01-03T11:00:00", timeZone: "America/Sao_Paulo" },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 40 }] },
    });
  });

  it("usa o fuso do aparelho quando nenhum é informado", async () => {
    const evento = await eventoDoCalendario({ slug: "praga", title: "Castelo", date: d("2027-01-03"), time: "10:00" });
    expect(evento?.start).toEqual({
      dateTime: "2027-01-03T10:00:00",
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  it("vira o dia e o ano quando o evento passa da meia-noite", async () => {
    const evento = await eventoDoCalendario(
      { slug: "berlin", title: "Réveillon", date: d("2026-12-31"), time: "23:30" },
      "Europe/Berlin",
    );
    expect(evento?.end).toEqual({ dateTime: "2027-01-01T00:30:00", timeZone: "Europe/Berlin" });
  });

  it("monta um evento de dia inteiro com o aviso padrão quando não há hora", async () => {
    const evento = await eventoDoCalendario({ slug: "viena", title: "Museu", date: d("2027-01-31") });
    expect(evento).toMatchObject({
      start: { date: "2027-01-31" },
      end: { date: "2027-02-01" },
      reminders: { useDefault: true },
    });
    expect(evento).not.toHaveProperty("location");
  });

  it("devolve undefined para item que não dá para posicionar", async () => {
    await expect(eventoDoCalendario({ slug: "x", title: "Algo" })).resolves.toBeUndefined();
    await expect(
      eventoDoCalendario({ slug: "x", title: "Trem", date: d("2027-01-02"), time: "06:23 → 10:21" }),
    ).resolves.toBeUndefined();
  });

  it("usa um id hex de 64 caracteres, estável para o mesmo item", async () => {
    const base = { slug: "praga", title: "Castelo", date: d("2027-01-03"), time: "10:00" };
    const a = await eventoDoCalendario(base);
    const b = await eventoDoCalendario({ ...base, time: "10:00", location: "Outra" });
    expect(a?.id).toMatch(/^[0-9a-f]{64}$/);
    expect(b?.id).toBe(a?.id);
  });

  it("trata 9:05 e 09:05 como o mesmo horário", async () => {
    const a = await eventoDoCalendario({ slug: "praga", title: "Café", date: d("2027-01-02"), time: "9:05" });
    const b = await eventoDoCalendario({ slug: "praga", title: "Café", date: d("2027-01-02"), time: "09:05" });
    expect(a?.id).toBe(b?.id);
  });

  it("muda o id quando muda o destino, a data, a hora ou o título", async () => {
    const base = { slug: "praga", title: "Castelo", date: d("2027-01-03"), time: "10:00" };
    const id = (await eventoDoCalendario(base))?.id;
    expect((await eventoDoCalendario({ ...base, slug: "viena" }))?.id).not.toBe(id);
    expect((await eventoDoCalendario({ ...base, date: d("2027-01-04") }))?.id).not.toBe(id);
    expect((await eventoDoCalendario({ ...base, time: "11:00" }))?.id).not.toBe(id);
    expect((await eventoDoCalendario({ ...base, title: "Ponte" }))?.id).not.toBe(id);
  });
});
