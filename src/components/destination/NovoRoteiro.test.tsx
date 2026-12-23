import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as roteiro from "../../data/roteiroExtra";
import type { Activity, Stay } from "../../data/trip";
import { ItineraryByDay } from "./ItineraryByDay";

vi.mock("../../data/roteiroExtra", async (original) => ({
  ...(await original<typeof import("../../data/roteiroExtra")>()),
  roteiroConfigurado: vi.fn(() => true),
  ouvirRoteiroExtra: vi.fn(),
  incluirRoteiro: vi.fn(),
}));

const mRoteiro = vi.mocked(roteiro);

const STAY: Stay = {
  slug: "berlin",
  name: "Berlin",
  startDate: { year: 2026, month: 12, day: 29 },
  endDate: { year: 2026, month: 12, day: 31 },
  lodging: [],
  transfer: [],
  itinerary: [],
  warnings: [],
};

const TODAY = { year: 2026, month: 12, day: 30 };

let emitir: (atividades: Activity[]) => void = () => {};

beforeEach(() => {
  mRoteiro.ouvirRoteiroExtra.mockImplementation((_slug, onDados) => {
    emitir = onDados;
    return () => {};
  });
  mRoteiro.incluirRoteiro.mockResolvedValue();
});

afterEach(() => vi.clearAllMocks());

function abrir() {
  render(<ItineraryByDay stay={STAY} today={TODAY} />);
  const botao = screen.getByRole("button", { name: "Novo roteiro" });
  expect(botao).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(botao);
  expect(botao).toHaveAttribute("aria-expanded", "true");
  return screen.getByRole("form", { name: "Novo roteiro" });
}

describe("Novo roteiro", () => {
  it("abre e fecha os campos pelo collapse", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Novo roteiro" }));
    expect(screen.queryByRole("form", { name: "Novo roteiro" })).not.toBeInTheDocument();
  });

  it("salva, mostra o toast e a lista recebe o item novo", async () => {
    const form = abrir();
    expect(within(form).getByLabelText("Dia")).toHaveValue("2026-12-30");
    fireEvent.change(within(form).getByLabelText("Horário"), { target: { value: "18:30" } });
    fireEvent.change(within(form).getByLabelText("Tipo"), { target: { value: "refeicao" } });
    fireEvent.change(within(form).getByLabelText("Descrição"), { target: { value: "  Jantar no Mitte " } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(mRoteiro.incluirRoteiro).toHaveBeenCalledWith("berlin", {
        data: "2026-12-30",
        horario: "18:30",
        tipo: "refeicao",
        titulo: "Jantar no Mitte",
      }),
    );
    expect(await screen.findByText(/Roteiro incluído · Jantar no Mitte, qua 30\/12 18:30/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Novo roteiro" })).not.toBeInTheDocument();

    act(() =>
      emitir([
        { id: "berlin-novo-x", date: TODAY, time: "18:30", title: "Jantar no Mitte", kind: "refeicao", warnings: [] },
      ]),
    );
    expect(screen.getByText("Jantar no Mitte", { selector: "span" })).toBeInTheDocument();
  });

  it("exige a descrição", async () => {
    const form = abrir();
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe a descrição.");
    expect(mRoteiro.incluirRoteiro).not.toHaveBeenCalled();
  });

  it("mostra erro quando o banco recusa", async () => {
    mRoteiro.incluirRoteiro.mockRejectedValue(new Error("x"));
    const form = abrir();
    fireEvent.change(within(form).getByLabelText("Descrição"), { target: { value: "Museu" } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar.");
  });
});
