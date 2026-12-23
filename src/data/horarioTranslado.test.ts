// @vitest-environment node
import { describe, expect, it } from "vitest";
import { lerHorario, separarHorario } from "./horarioTranslado";

describe("separarHorario", () => {
  it("separa o horário das notas", () => {
    expect(separarHorario("02/01 06:23 → 10:21 (Praha-Holešovice) · RJ 251 · vagão 257, lugares 84–87")).toEqual({
      quando: "02/01 06:23 → 10:21 (Praha-Holešovice)",
      notas: ["RJ 251", "vagão 257, lugares 84–87"],
    });
  });
});

describe("lerHorario", () => {
  it("lê partida, chegada, estação e duração", () => {
    expect(lerHorario("02/01 06:23 → 10:21 (Praha-Holešovice)")).toEqual({
      partida: { data: "02/01", hora: "06:23" },
      chegada: { data: undefined, hora: "10:21" },
      estacaoChegada: "Praha-Holešovice",
      duracao: "3h58",
    });
  });

  it("horário aproximado: duração com ~", () => {
    expect(lerHorario("05/01 08:35 → ~09:57 (Plzeň hl.n.)")?.duracao).toBe("~1h22");
  });

  it("noite adentro, com a data de chegada", () => {
    const horario = lerHorario("13/01 23:35 → 14/01 06:25 (Kraków MDA, plataforma G14-G17)");
    expect(horario?.chegada).toEqual({ data: "14/01", hora: "06:25" });
    expect(horario?.estacaoChegada).toBe("Kraków MDA, plataforma G14-G17");
    expect(horario?.duracao).toBe("6h50");
  });

  it("chegada antes da partida sem data: dia seguinte; virada de ano com data", () => {
    expect(lerHorario("22:10 → 01:05")?.duracao).toBe("2h55");
    expect(lerHorario("31/12 23:00 → 01/01 00:30")?.duracao).toBe("1h30");
  });

  it("menos de uma hora e sem estação", () => {
    expect(lerHorario("10:00 → 10:45")).toMatchObject({ estacaoChegada: undefined, duracao: "45min" });
  });

  it("texto em outro formato: não lê", () => {
    expect(lerHorario("manhã, horário a confirmar")).toBeUndefined();
  });
});
