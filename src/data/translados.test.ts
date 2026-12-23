import { describe, expect, it } from "vitest";
import { aplicarExtras } from "./translados";
import type { Trip } from "./trip";

const TRIP: Trip = {
  title: "t",
  origin: "GRU",
  generalItems: [],
  stays: [
    {
      slug: "berlin",
      name: "Berlin",
      lodging: [],
      itinerary: [],
      warnings: [],
      transfer: [
        { id: "berlin-translado-0", kind: "translado", title: "Translado para Praga", status: "pendente", warnings: [] },
      ],
    },
    { slug: "praga", name: "Praga", lodging: [], itinerary: [], warnings: [], transfer: [] },
  ],
};

describe("aplicarExtras", () => {
  it("sem extras devolve a mesma viagem", () => {
    expect(aplicarExtras(TRIP, { translados: [], comprados: new Set() })).toBe(TRIP);
  });

  it("junta translados novos na estadia certa, pendentes", () => {
    const trip = aplicarExtras(TRIP, {
      translados: [
        { id: "x1", destino: "praga", modo: "ônibus", partida: "Praga", chegada: "Viena", horario: "15/01 08:30 → 12:30", valor: 19, moeda: "EUR" },
      ],
      comprados: new Set(),
    });
    expect(trip.stays[1].transfer).toEqual([
      expect.objectContaining({
        id: "praga-novo-translado-x1",
        status: "pendente",
        mode: "ônibus",
        departure: "Praga",
        arrival: "Viena",
        time: "15/01 08:30 → 12:30",
        value: 19,
        currency: "EUR",
      }),
    ]);
    expect(trip.stays[0].transfer).toHaveLength(1);
  });

  it("acende os itens marcados como comprados, do json e novos", () => {
    const trip = aplicarExtras(TRIP, {
      translados: [{ id: "x1", destino: "berlin", modo: "trem", partida: "", chegada: "Dresden", horario: "" }],
      comprados: new Set(["berlin-translado-0", "berlin-novo-translado-x1"]),
    });
    expect(trip.stays[0].transfer.map((t) => t.status)).toEqual(["comprado", "comprado"]);
  });
});
