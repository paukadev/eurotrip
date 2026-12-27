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
        { id: "berlin-translado-0", kind: "translado", title: "Translado para Praga", status: "pendente", warnings: [], origin: {}, destination: {}, notes: [] },
        { id: "berlin-translado-1", kind: "translado", title: "Translado para Dresden", status: "pendente", warnings: [], origin: {}, destination: {}, notes: [] },
      ],
    },
  ],
};

describe("aplicarExtras", () => {
  it("sem compras devolve a mesma viagem", () => {
    expect(aplicarExtras(TRIP, { comprados: new Set() })).toBe(TRIP);
  });

  it("acende só os itens marcados como comprados", () => {
    const trip = aplicarExtras(TRIP, { comprados: new Set(["berlin-translado-1"]) });
    expect(trip.stays[0].transfer.map((t) => t.status)).toEqual(["pendente", "comprado"]);
  });
});

describe("aplicarExtras no roteiro", () => {
  it("acende o item do roteiro pendente marcado como comprado", () => {
    const comRoteiro: Trip = {
      ...TRIP,
      stays: [
        {
          ...TRIP.stays[0],
          itinerary: [
            { id: "berlin-atividade-0", title: "Museu", kind: "atracao", status: "pendente", warnings: [] },
            { id: "berlin-atividade-1", title: "Passeio", kind: "passeio", warnings: [] },
          ],
        },
      ],
    };
    const trip = aplicarExtras(comRoteiro, { comprados: new Set(["berlin-atividade-0", "berlin-atividade-1"]) });
    expect(trip.stays[0].itinerary.map((a) => a.status)).toEqual(["comprado", undefined]);
  });
});

describe("docId do destino", () => {
  it("a estadia guarda o id do documento do Firestore, para gravar de volta", async () => {
    const { interpretarViagem } = await import("./trip");
    const result = interpretarViagem({ destinos: [{ docId: "berlin-2", name: "Berlin", inicioData: "2027-01-15", fimData: "2027-01-16" }] });
    expect(result.ok && result.trip.stays[0]).toMatchObject({ slug: "berlin", docId: "berlin-2" });
  });
});
