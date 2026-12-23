import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as translados from "../../data/translados";
import type { TransferItem } from "../../data/trip";
import { montarHorario } from "./NovoTranslado";
import { TransferSection } from "./TransferSection";

vi.mock("../../data/translados", async (original) => ({
  ...(await original<typeof import("../../data/translados")>()),
  transladosConfigurado: vi.fn(() => true),
  incluirTranslado: vi.fn(),
  marcarComprado: vi.fn(),
}));

const mT = vi.mocked(translados);

const DIAS = [
  { year: 2027, month: 1, day: 4 },
  { year: 2027, month: 1, day: 5 },
];

const PENDENTE: TransferItem = {
  id: "cracovia-translado-0",
  kind: "translado",
  title: "Translado para Budapeste",
  status: "pendente",
  warnings: [],
  mode: "onibus",
  departure: "Cracóvia",
  arrival: "Budapeste",
};

beforeEach(() => {
  mT.incluirTranslado.mockResolvedValue();
  mT.marcarComprado.mockResolvedValue();
});
afterEach(() => vi.clearAllMocks());

function renderizar(transfer: TransferItem[] = [PENDENTE]) {
  return render(
    <TransferSection transfer={transfer} from="Cracóvia" docId="cracovia" dias={DIAS} proximo="Budapeste" />,
  );
}

describe("montarHorario", () => {
  it("monta o texto que o card lê, virando o dia quando chega antes da saída", () => {
    expect(montarHorario(DIAS[1], "09:00", "13:20")).toBe("05/01 09:00 → 13:20");
    expect(montarHorario(DIAS[1], "23:35", "06:25")).toBe("05/01 23:35 → 06/01 06:25");
    expect(montarHorario(DIAS[1], "09:00", "")).toBe("05/01 09:00");
    expect(montarHorario(DIAS[1], "", "10:00")).toBe("");
  });
});

describe("Novo translado", () => {
  it("abre, salva com os padrões do destino e mostra o toast", async () => {
    renderizar([]);
    const botao = screen.getByRole("button", { name: "Novo translado" });
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    const form = screen.getByRole("form", { name: "Novo translado" });
    expect(within(form).getByLabelText("Partida")).toHaveValue("Cracóvia");
    expect(within(form).getByLabelText("Chegada")).toHaveValue("Budapeste");
    expect(within(form).getByLabelText("Dia")).toHaveValue("2027-01-05");

    fireEvent.change(within(form).getByLabelText("Tipo"), { target: { value: "onibus" } });
    fireEvent.change(within(form).getByLabelText("Saída"), { target: { value: "09:00" } });
    fireEvent.change(within(form).getByLabelText("Chegada às"), { target: { value: "16:10" } });
    fireEvent.change(within(form).getByLabelText("Valor"), { target: { value: "29,90" } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(mT.incluirTranslado).toHaveBeenCalledWith("cracovia", {
        modo: "onibus",
        partida: "Cracóvia",
        chegada: "Budapeste",
        horario: "05/01 09:00 → 16:10",
        valor: 29.9,
        moeda: "EUR",
      }),
    );
    expect(await screen.findByText(/Translado incluído · Cracóvia → Budapeste, ter 05\/01 09:00/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Novo translado" })).not.toBeInTheDocument();
  });

  it("recusa valor inválido", async () => {
    renderizar([]);
    fireEvent.click(screen.getByRole("button", { name: "Novo translado" }));
    const form = screen.getByRole("form", { name: "Novo translado" });
    fireEvent.change(within(form).getByLabelText("Valor"), { target: { value: "abc" } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Valor inválido");
    expect(mT.incluirTranslado).not.toHaveBeenCalled();
  });
});

describe("Sem documento do destino", () => {
  it("viagem vinda do arquivo não mostra formulário nem botão", () => {
    render(<TransferSection transfer={[PENDENTE]} from="Cracóvia" dias={DIAS} />);
    expect(screen.queryByRole("button", { name: "Novo translado" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Comprado/ })).not.toBeInTheDocument();
  });
});

describe("Botão Comprado", () => {
  it("aparece só no translado pendente e marca pelo id do item", async () => {
    renderizar([PENDENTE, { ...PENDENTE, id: "cracovia-translado-1", status: "comprado" }]);
    const botoes = screen.getAllByRole("button", { name: /^Comprado/ });
    expect(botoes).toHaveLength(1);
    fireEvent.click(botoes[0]);
    await waitFor(() => expect(mT.marcarComprado).toHaveBeenCalledWith("cracovia-translado-0"));
    expect(await screen.findByText("Translado comprado · Cracóvia → Budapeste")).toBeInTheDocument();
  });

  it("não aparece sem Firebase", () => {
    mT.transladosConfigurado.mockReturnValue(false);
    renderizar();
    expect(screen.queryByRole("button", { name: /^Comprado/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Novo translado" })).not.toBeInTheDocument();
  });
});
