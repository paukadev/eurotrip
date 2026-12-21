import { describe, expect, it } from "vitest";
import { calcularAcerto, formatReais, parseValor } from "./acerto";

describe("calcularAcerto", () => {
  it("lista vazia não gera transferências", () => {
    expect(calcularAcerto([])).toEqual({ totalGeral: 0, parte: 0, porCasal: [], transferencias: [] });
  });

  it("um casal só não deve nada a ninguém", () => {
    const acerto = calcularAcerto([{ casal: "Casal A", valor: 300 }]);
    expect(acerto.porCasal).toEqual([{ casal: "Casal A", pago: 300, saldo: 0 }]);
    expect(acerto.transferencias).toEqual([]);
  });

  it("exemplo do pedido: A pagou 2000, B pagou 1000, B deve 500 a A", () => {
    const acerto = calcularAcerto([
      { casal: "Casal A", valor: 2000 },
      { casal: "Casal B", valor: 1000 },
    ]);
    expect(acerto.totalGeral).toBe(3000);
    expect(acerto.parte).toBe(1500);
    expect(acerto.porCasal).toEqual([
      { casal: "Casal A", pago: 2000, saldo: 500 },
      { casal: "Casal B", pago: 1000, saldo: -500 },
    ]);
    expect(acerto.transferencias).toEqual([{ de: "Casal B", para: "Casal A", valor: 500 }]);
  });

  it("soma vários lançamentos do mesmo casal", () => {
    const acerto = calcularAcerto([
      { casal: "Casal A", valor: 1000 },
      { casal: "Casal A", valor: 1000 },
      { casal: "Casal B", valor: 1000 },
    ]);
    expect(acerto.transferencias).toEqual([{ de: "Casal B", para: "Casal A", valor: 500 }]);
  });

  it("contas zeradas quando cada casal pagou a mesma coisa", () => {
    const acerto = calcularAcerto([
      { casal: "Casal A", valor: 750.5 },
      { casal: "Casal B", valor: 750.5 },
    ]);
    expect(acerto.transferencias).toEqual([]);
  });

  it("três casais dividem por três, em centavos", () => {
    const acerto = calcularAcerto([
      { casal: "A", valor: 100 },
      { casal: "B", valor: 0.01 },
      { casal: "C", valor: 0.01 },
    ]);
    expect(acerto.totalGeral).toBe(100.02);
    expect(acerto.parte).toBe(33.34);
    expect(acerto.transferencias).toEqual([
      { de: "B", para: "A", valor: 33.33 },
      { de: "C", para: "A", valor: 33.33 },
    ]);
  });

  it("evita erro de ponto flutuante", () => {
    const acerto = calcularAcerto([
      { casal: "A", valor: 0.1 },
      { casal: "A", valor: 0.2 },
      { casal: "B", valor: 0 },
    ]);
    expect(acerto.porCasal[0].pago).toBe(0.3);
    expect(acerto.transferencias).toEqual([{ de: "B", para: "A", valor: 0.15 }]);
  });
});

describe("parseValor", () => {
  it.each([
    ["1000", 1000],
    ["1000,5", 1000.5],
    ["1.234,56", 1234.56],
    ["1.500", 1500],
    ["1.234", 1234],
    ["12.50", 12.5],
    ["1.50", 1.5],
    [" R$ 80,00 ", 80],
  ])("lê %j como %d", (texto, esperado) => {
    expect(parseValor(texto)).toBe(esperado);
  });

  it.each(["", "0", "0,00", "-5", "abc", "1,234", "12.345.678", "1000001"])("rejeita %j", (texto) => {
    expect(parseValor(texto)).toBeNull();
  });
});

describe("formatReais", () => {
  it("formata com separadores brasileiros e espaço comum", () => {
    expect(formatReais(1234.5)).toBe("R$ 1.234,50");
    expect(formatReais(0)).toBe("R$ 0,00");
  });
});
