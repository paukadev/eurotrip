import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as roteiro from "../../data/roteiroExtra";
import type { Activity, Stay } from "../../data/trip";
import { ItineraryByDay } from "./ItineraryByDay";

vi.mock("../../data/roteiroExtra", async (original) => ({
  ...(await original<typeof import("../../data/roteiroExtra")>()),
  roteiroConfigurado: vi.fn(() => true),
  ouvirRoteiroExtra: vi.fn(),
  incluirRoteiro: vi.fn(),
  editarRoteiro: vi.fn(),
}));

const mR = vi.mocked(roteiro);
const d3 = { year: 2027, month: 1, day: 3 };
const d4 = { year: 2027, month: 1, day: 4 };

const EXTRA: Activity = {
  id: "praga-novo-abc",
  ref: { tipo: "extra", id: "abc" },
  date: d4,
  title: "Jantar no Lokál",
  kind: "refeicao",
  warnings: [],
};

const STAY: Stay = {
  slug: "praga",
  docId: "praga",
  name: "Praga",
  startDate: d3,
  endDate: d4,
  lodging: [],
  transfer: [],
  warnings: [],
  itinerary: [
    {
      id: "praga-atividade-2",
      ref: { tipo: "lista", indice: 2 },
      date: d3,
      time: "10:00",
      title: "Castelo de Praga",
      kind: "atracao",
      status: "pendente",
      warnings: [],
    },
  ],
};

beforeEach(() => {
  mR.ouvirRoteiroExtra.mockImplementation((_slug, onDados) => {
    onDados([EXTRA]);
    return () => {};
  });
  mR.editarRoteiro.mockResolvedValue();
});
afterEach(() => vi.clearAllMocks());

describe("Editar roteiro", () => {
  it("tocar no texto abre o formulário preenchido; salvar grava na lista do destino", async () => {
    render(<ItineraryByDay stay={STAY} today={d3} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar: Castelo de Praga" }));

    const toggle = screen.getByRole("button", { name: "Editar roteiro" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const form = screen.getByRole("form", { name: "Editar roteiro" });
    expect(within(form).getByLabelText("Dia")).toHaveValue("2027-01-03");
    expect(within(form).getByLabelText("Horário")).toHaveValue("10:00");
    expect(within(form).getByLabelText("Tipo")).toHaveValue("atracao");
    expect(within(form).getByLabelText("Descrição")).toHaveValue("Castelo de Praga");
    expect(within(form).getByLabelText("Descrição")).toHaveFocus();

    fireEvent.change(within(form).getByLabelText("Horário"), { target: { value: "09:30" } });
    fireEvent.change(within(form).getByLabelText("Descrição"), { target: { value: "Castelo de Praga – circuito B" } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(mR.editarRoteiro).toHaveBeenCalledWith(
        { slug: "praga", docId: "praga", ref: { tipo: "lista", indice: 2 }, original: { titulo: "Castelo de Praga", data: "2027-01-03" } },
        { data: "2027-01-03", horario: "09:30", tipo: "atracao", titulo: "Castelo de Praga – circuito B" },
      ),
    );
    expect(await screen.findByText("Roteiro atualizado · Castelo de Praga – circuito B, dom 03/01 09:30")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo roteiro" })).toHaveAttribute("aria-expanded", "false");
    expect(mR.incluirRoteiro).not.toHaveBeenCalled();
  });

  it("item incluído pelo app edita o documento da subcoleção", async () => {
    render(<ItineraryByDay stay={STAY} today={d3} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar: Jantar no Lokál" }));
    const form = screen.getByRole("form", { name: "Editar roteiro" });
    expect(within(form).getByLabelText("Tipo")).toHaveValue("refeicao");
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(mR.editarRoteiro).toHaveBeenCalledWith(
        expect.objectContaining({ ref: { tipo: "extra", id: "abc" } }),
        { data: "2027-01-04", horario: "", tipo: "refeicao", titulo: "Jantar no Lokál" },
      ),
    );
  });

  it("cancelar volta ao novo roteiro sem gravar", () => {
    render(<ItineraryByDay stay={STAY} today={d3} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar: Castelo de Praga" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Novo roteiro" })).toHaveAttribute("aria-expanded", "false");
    expect(mR.editarRoteiro).not.toHaveBeenCalled();
  });

  it("item que mudou no banco pede para tocar de novo", async () => {
    mR.editarRoteiro.mockRejectedValue(new roteiro.RoteiroMudou());
    render(<ItineraryByDay stay={STAY} today={d3} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar: Castelo de Praga" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("mudou no banco");
  });

  it("sem documento do destino o texto não é botão", () => {
    render(<ItineraryByDay stay={{ ...STAY, docId: undefined }} today={d3} />);
    expect(screen.queryByRole("button", { name: /^Editar:/ })).not.toBeInTheDocument();
    expect(screen.getByText("Castelo de Praga")).toBeInTheDocument();
  });
});
