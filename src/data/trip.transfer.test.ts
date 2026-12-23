import { describe, expect, it, vi, afterEach } from "vitest";
import { normalizeTransfer, loadTrip } from "./trip";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalizeTransfer", () => {
  it("UT-060: maps modo/origem/destino/notas/status/valor", () => {
    const item = normalizeTransfer(
      {
        modo: "trem",
        origem: { cidade: "Viena", estacao: "Wien Hbf", dia: "2027-01-10", horario: "09:40" },
        destino: { cidade: "Budapeste", estacao: "Budapest-Keleti", dia: "2027-01-10", horario: "12:35" },
        notas: ["RJX 269", " "],
        status: "pendente",
        valor: 40,
        moeda: "EUR",
      },
      "viena-1",
      0,
    );
    expect(item).toMatchObject({
      mode: "trem",
      title: "Translado para Budapeste",
      origin: { city: "Viena", station: "Wien Hbf", date: { year: 2027, month: 1, day: 10 }, time: "09:40" },
      destination: { city: "Budapeste", station: "Budapest-Keleti", date: { year: 2027, month: 1, day: 10 }, time: "12:35" },
      notes: ["RJX 269"],
      status: "pendente",
      value: 40,
      currency: "EUR",
    });
  });

  it("UT-061: the last stay with no translados[] has no outbound transfer", async () => {
    const body = JSON.stringify({
      destinos: [{ name: "Berlin", inicioData: "2027-01-02", fimData: "2027-01-05" }],
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status: 200 })));
    const result = await loadTrip();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.trip.stays[0].transfer).toEqual([]);
    }
  });

  it("UT-062: transfer without origem/destino still has status, empty ends and notes", () => {
    const item = normalizeTransfer({ modo: "voo", status: "pendente", origem: {}, destino: {}, notas: [] }, "s", 0);
    expect(item).toMatchObject({ status: "pendente", origin: {}, destination: {}, notes: [] });
    expect(item.origin.time).toBeUndefined();
  });

  it("UT-063: empty strings become absent; an unreadable dia warns", () => {
    const item = normalizeTransfer(
      { modo: "trem", origem: { cidade: "Praga", estacao: "", dia: "", horario: "" }, destino: { cidade: "Lisboa", dia: "amanhã" }, notas: [] },
      "s",
      0,
    );
    expect(item.origin).toEqual({ city: "Praga", station: undefined, date: undefined, time: undefined });
    expect(item.destination.city).toBe("Lisboa");
    expect(item.warnings).toContain('Dia de chegada não reconhecido: "amanhã".');
  });
});
