import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Gasto } from "../../data/acerto";
import * as financeiro from "../../data/financeiro";
import { FinanceSection } from "./FinanceSection";

vi.mock("../../data/financeiro", () => ({
  financeiroConfigurado: vi.fn(),
  ouvirGastos: vi.fn(),
  incluirGasto: vi.fn(),
  excluirGasto: vi.fn(),
}));

const mocked = vi.mocked(financeiro);

function gasto(parcial: Partial<Gasto> & Pick<Gasto, "id" | "casal" | "valor" | "descricao">): Gasto {
  return { criadoEm: new Date(2026, 11, 21, 14, 30), ...parcial };
}

const EXEMPLO: Gasto[] = [
  gasto({ id: "2", casal: "Casal B", valor: 1000, descricao: "Hospedagem Praga" }),
  gasto({ id: "1", casal: "Casal A", valor: 2000, descricao: "Passagens" }),
];

function emitir(gastos: Gasto[]) {
  mocked.ouvirGastos.mockImplementation((onDados) => {
    onDados(gastos);
    return () => {};
  });
}

function preencher(campos: { casal?: string; novoCasal?: string; valor?: string; descricao?: string }) {
  if (campos.casal !== undefined) fireEvent.change(screen.getByLabelText("Casal"), { target: { value: campos.casal } });
  if (campos.novoCasal !== undefined)
    fireEvent.change(screen.getByLabelText("Nome do casal"), { target: { value: campos.novoCasal } });
  if (campos.valor !== undefined) fireEvent.change(screen.getByLabelText("Valor (R$)"), { target: { value: campos.valor } });
  if (campos.descricao !== undefined)
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: campos.descricao } });
}

beforeEach(() => {
  mocked.financeiroConfigurado.mockReturnValue(true);
  mocked.incluirGasto.mockResolvedValue(undefined);
  mocked.excluirGasto.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("FinanceSection", () => {
  it("mostra o total por casal, o total geral e quem deve a quem", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    const cards = screen.getAllByTestId("financeiro-casal");
    expect(cards[0]).toHaveTextContent("Casal A");
    expect(cards[0]).toHaveTextContent("R$ 2.000,00");
    expect(cards[1]).toHaveTextContent("Casal B");
    expect(cards[1]).toHaveTextContent("R$ 1.000,00");
    expect(screen.getByTestId("financeiro-total")).toHaveTextContent("R$ 3.000,00");
    expect(screen.getByTestId("financeiro-total")).toHaveTextContent("R$ 1.500,00 por casal");
    expect(screen.getByTestId("financeiro-acerto")).toHaveTextContent("Casal B deve R$ 500,00 a Casal A");
  });

  it("lista os lançamentos na ordem recebida", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    const itens = screen.getAllByTestId("financeiro-item");
    expect(itens[0]).toHaveTextContent("Hospedagem Praga");
    expect(itens[1]).toHaveTextContent("Passagens");
  });

  it("mostra 'Contas zeradas' quando ninguém deve nada", () => {
    emitir([
      gasto({ id: "1", casal: "Casal A", valor: 100, descricao: "x" }),
      gasto({ id: "2", casal: "Casal B", valor: 100, descricao: "y" }),
    ]);
    render(<FinanceSection />);

    expect(screen.getByTestId("financeiro-acerto")).toHaveTextContent("Contas zeradas");
  });

  it("sem lançamentos mostra o estado vazio e pede o nome do casal", () => {
    emitir([]);
    render(<FinanceSection />);

    expect(screen.getByText("Nenhum gasto lançado ainda.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do casal")).toBeInTheDocument();
    expect(screen.queryByLabelText("Casal")).not.toBeInTheDocument();
  });

  it("inclui um gasto de um casal existente e limpa valor e descrição", async () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ casal: "Casal B", valor: "1.234,56", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    await waitFor(() =>
      expect(mocked.incluirGasto).toHaveBeenCalledWith({ casal: "Casal B", valor: 1234.56, descricao: "Jantar" }),
    );
    await waitFor(() => expect(screen.getByLabelText("Valor (R$)")).toHaveValue(""));
    expect(screen.getByLabelText("Descrição")).toHaveValue("");
  });

  it("'+ novo casal' mostra o campo de nome e grava o nome digitado", async () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ casal: "__novo__" });
    preencher({ novoCasal: "  Casal C ", valor: "50", descricao: "Táxi" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    await waitFor(() =>
      expect(mocked.incluirGasto).toHaveBeenCalledWith({ casal: "Casal C", valor: 50, descricao: "Táxi" }),
    );
  });

  it("aceita 1.500 como milhar", async () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ valor: "1.500", descricao: "Hotel" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    await waitFor(() => expect(mocked.incluirGasto).toHaveBeenCalledWith(expect.objectContaining({ valor: 1500 })));
  });

  it("bloqueia valor zero", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ valor: "0", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(screen.getByText("Valor inválido. Use 1500 ou 1.500,00 (até R$ 1.000.000).")).toBeInTheDocument();
    expect(mocked.incluirGasto).not.toHaveBeenCalled();
  });

  it("bloqueia descrição vazia", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ valor: "10", descricao: "   " });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(screen.getByText("Informe a descrição.")).toBeInTheDocument();
    expect(mocked.incluirGasto).not.toHaveBeenCalled();
  });

  it("bloqueia novo casal sem nome", () => {
    emitir([]);
    render(<FinanceSection />);

    preencher({ valor: "10", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(screen.getByText("Informe o casal.")).toBeInTheDocument();
    expect(mocked.incluirGasto).not.toHaveBeenCalled();
  });

  it("se a gravação falhar, mostra o erro e mantém o que foi digitado", async () => {
    emitir(EXEMPLO);
    mocked.incluirGasto.mockRejectedValue(new Error("offline"));
    render(<FinanceSection />);

    preencher({ valor: "10", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(await screen.findByText("Não foi possível salvar. Tente de novo.")).toBeInTheDocument();
    expect(screen.getByLabelText("Descrição")).toHaveValue("Jantar");
    expect(screen.getByLabelText("Valor (R$)")).toHaveValue("10");
  });

  it("só exclui depois da confirmação", async () => {
    emitir(EXEMPLO);
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<FinanceSection />);

    const botao = screen.getByRole("button", { name: "Excluir Passagens" });
    fireEvent.click(botao);
    expect(mocked.excluirGasto).not.toHaveBeenCalled();

    fireEvent.click(botao);
    await waitFor(() => expect(mocked.excluirGasto).toHaveBeenCalledWith("1"));
    expect(confirmar).toHaveBeenCalledTimes(2);
  });

  it("mostra aviso quando a conexão falha", () => {
    mocked.ouvirGastos.mockImplementation((_onDados, onErro) => {
      onErro(new Error("permission-denied"));
      return () => {};
    });
    render(<FinanceSection />);

    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os gastos agora.");
  });

  it("se o casal selecionado some da lista, passa a gravar no casal visível", async () => {
    let emitirDados: (gastos: Gasto[]) => void = () => {};
    mocked.ouvirGastos.mockImplementation((onDados) => {
      emitirDados = onDados;
      onDados(EXEMPLO);
      return () => {};
    });
    render(<FinanceSection />);

    preencher({ casal: "Casal B" });
    act(() => emitirDados([EXEMPLO[1]]));
    preencher({ valor: "10", descricao: "Jantar" });
    expect(screen.getByLabelText("Casal")).toHaveValue("Casal A");
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    await waitFor(() =>
      expect(mocked.incluirGasto).toHaveBeenCalledWith({ casal: "Casal A", valor: 10, descricao: "Jantar" }),
    );
  });

  it("mostra aviso e não conecta quando não está configurado", () => {
    mocked.financeiroConfigurado.mockReturnValue(false);
    render(<FinanceSection />);

    expect(screen.getByRole("alert")).toHaveTextContent("Financeiro não configurado");
    expect(mocked.ouvirGastos).not.toHaveBeenCalled();
  });

  it("mostra 'Carregando gastos…' até chegarem os dados", () => {
    mocked.ouvirGastos.mockImplementation(() => () => {});
    render(<FinanceSection />);

    expect(screen.getByRole("status")).toHaveTextContent("Carregando gastos…");
  });

  it("cancela a assinatura ao desmontar", () => {
    const cancelar = vi.fn();
    mocked.ouvirGastos.mockImplementation(() => cancelar);
    const { unmount } = render(<FinanceSection />);

    unmount();
    expect(cancelar).toHaveBeenCalledTimes(1);
  });
});
