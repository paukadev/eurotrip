import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as translados from "../../data/translados";
import type { TransferItem } from "../../data/trip";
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
  origin: { city: "Cracóvia" },
  destination: { city: "Budapeste" },
  notes: [],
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

describe("Novo translado", () => {
  it("abre, salva origem e destino e mostra o toast", async () => {
    renderizar([]);
    const botao = screen.getByRole("button", { name: "Novo translado" });
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    const form = screen.getByRole("form", { name: "Novo translado" });
    const origem = within(form).getByRole("group", { name: "Origem" });
    const destino = within(form).getByRole("group", { name: "Destino" });
    expect(within(origem).getByLabelText("Cidade")).toHaveValue("Cracóvia");
    expect(within(destino).getByLabelText("Cidade")).toHaveValue("Budapeste");
    expect(within(origem).getByLabelText("Dia")).toHaveValue("2027-01-05");
    // a chegada pode ser no dia seguinte ao fim da estadia
    expect(within(within(destino).getByLabelText("Dia")).getAllByRole("option")).toHaveLength(3);

    fireEvent.change(within(form).getByLabelText("Tipo"), { target: { value: "onibus" } });
    fireEvent.change(within(origem).getByLabelText("Estação"), { target: { value: " Kraków MDA " } });
    fireEvent.change(within(origem).getByLabelText("Horário"), { target: { value: "23:35" } });
    fireEvent.change(within(destino).getByLabelText("Estação"), { target: { value: "Népliget" } });
    fireEvent.change(within(destino).getByLabelText("Dia"), { target: { value: "2027-01-06" } });
    fireEvent.change(within(destino).getByLabelText("Horário"), { target: { value: "06:25" } });
    fireEvent.change(within(form).getByLabelText("Valor"), { target: { value: "29,90" } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(mT.incluirTranslado).toHaveBeenCalledWith("cracovia", {
        modo: "onibus",
        origem: { cidade: "Cracóvia", estacao: "Kraków MDA", dia: "2027-01-05", horario: "23:35" },
        destino: { cidade: "Budapeste", estacao: "Népliget", dia: "2027-01-06", horario: "06:25" },
        valor: 29.9,
        moeda: "EUR",
      }),
    );
    expect(await screen.findByText(/Translado incluído · Cracóvia → Budapeste, ter 05\/01 23:35/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Novo translado" })).not.toBeInTheDocument();
  });

  it("o dia da chegada acompanha o da partida até ser escolhido", () => {
    renderizar([]);
    fireEvent.click(screen.getByRole("button", { name: "Novo translado" }));
    const origem = screen.getByRole("group", { name: "Origem" });
    const destino = screen.getByRole("group", { name: "Destino" });
    fireEvent.change(within(origem).getByLabelText("Dia"), { target: { value: "2027-01-04" } });
    expect(within(destino).getByLabelText("Dia")).toHaveValue("2027-01-04");
  });

  it("recusa chegada antes da partida no mesmo dia", async () => {
    renderizar([]);
    fireEvent.click(screen.getByRole("button", { name: "Novo translado" }));
    fireEvent.change(within(screen.getByRole("group", { name: "Origem" })).getByLabelText("Horário"), { target: { value: "23:35" } });
    fireEvent.change(within(screen.getByRole("group", { name: "Destino" })).getByLabelText("Horário"), { target: { value: "06:25" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A chegada é antes da partida");
    expect(mT.incluirTranslado).not.toHaveBeenCalled();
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
