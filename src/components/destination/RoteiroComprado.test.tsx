import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as roteiro from "../../data/roteiroExtra";
import * as translados from "../../data/translados";
import type { Stay } from "../../data/trip";
import { ItineraryByDay } from "./ItineraryByDay";

vi.mock("../../data/roteiroExtra", async (original) => ({
  ...(await original<typeof import("../../data/roteiroExtra")>()),
  roteiroConfigurado: vi.fn(() => true),
  ouvirRoteiroExtra: vi.fn(() => () => {}),
}));
vi.mock("../../data/translados", async (original) => ({
  ...(await original<typeof import("../../data/translados")>()),
  marcarComprado: vi.fn(),
}));

const mRoteiro = vi.mocked(roteiro);
const mT = vi.mocked(translados);
const dia = { year: 2027, month: 1, day: 3 };

const STAY: Stay = {
  slug: "praga",
  docId: "praga",
  name: "Praga",
  startDate: dia,
  endDate: dia,
  lodging: [],
  transfer: [],
  warnings: [],
  itinerary: [
    { id: "praga-atividade-0", date: dia, time: "10:00", title: "Castelo de Praga", kind: "atracao", status: "pendente", warnings: [] },
    { id: "praga-atividade-1", date: dia, time: "14:00", title: "Relógio Astronômico", kind: "atracao", status: "comprado", warnings: [] },
  ],
};

beforeEach(() => {
  mT.marcarComprado.mockResolvedValue();
});
afterEach(() => vi.clearAllMocks());

describe("Roteiro: pendente marca como comprado", () => {
  it("só o pendente é botão; o toque grava pelo id e mostra o toast", async () => {
    render(<ItineraryByDay stay={STAY} today={dia} />);
    const botoes = screen.getAllByRole("button", { name: /^Pendente/ });
    expect(botoes).toHaveLength(1);
    expect(botoes[0]).toHaveAccessibleName(/^Pendente.*marcar Castelo de Praga como comprado$/);
    expect(screen.getByText("Comprado").closest("button")).toBeNull();

    fireEvent.click(botoes[0]);
    await waitFor(() => expect(mT.marcarComprado).toHaveBeenCalledWith("praga-atividade-0"));
    expect(await screen.findByText("Roteiro comprado · Castelo de Praga")).toBeInTheDocument();
  });

  it("falha aparece na linha", async () => {
    mT.marcarComprado.mockRejectedValue(new Error("falhou"));
    render(<ItineraryByDay stay={STAY} today={dia} />);
    fireEvent.click(screen.getByRole("button", { name: /^Pendente/ }));
    expect(await screen.findByText("Não foi possível marcar como comprado. Tente de novo.")).toBeInTheDocument();
  });

  it("sem documento do destino (viagem do arquivo) o selo não é botão", () => {
    render(<ItineraryByDay stay={{ ...STAY, docId: undefined }} today={dia} />);
    expect(screen.queryByRole("button", { name: /^Pendente/ })).not.toBeInTheDocument();
    expect(screen.getByText("Pendente")).toBeInTheDocument();
    expect(mRoteiro.roteiroConfigurado).toHaveBeenCalled();
  });
});
