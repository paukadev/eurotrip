import { describe, expect, it } from "vitest";
import { duracaoTranslado } from "./horarioTranslado";

const d = (day: number, month = 1) => ({ year: 2027, month, day });

describe("duracaoTranslado", () => {
  it("no mesmo dia", () => {
    expect(duracaoTranslado({ date: d(2), time: "06:23" }, { date: d(2), time: "10:21" })).toBe("3h58");
  });

  it("aproximada quando uma ponta tem ~", () => {
    expect(duracaoTranslado({ date: d(5), time: "08:35" }, { date: d(5), time: "~09:57" })).toBe("~1h22");
  });

  it("noturno, com os dias", () => {
    expect(duracaoTranslado({ date: d(13), time: "23:35" }, { date: d(14), time: "06:25" })).toBe("6h50");
    expect(duracaoTranslado({ date: d(31, 12), time: "23:00" }, { date: { year: 2028, month: 1, day: 1 }, time: "00:30" })).toBe("1h30");
  });

  it("noturno sem dias vira o dia seguinte", () => {
    expect(duracaoTranslado({ time: "22:10" }, { time: "01:05" })).toBe("2h55");
  });

  it("minutos e indefinida", () => {
    expect(duracaoTranslado({ time: "10:00" }, { time: "10:45" })).toBe("45min");
    expect(duracaoTranslado({ time: "10:00" }, {})).toBeUndefined();
    expect(duracaoTranslado({ time: "manhã" }, { time: "10:00" })).toBeUndefined();
    expect(duracaoTranslado({ date: d(3), time: "10:00" }, { date: d(2), time: "11:00" })).toBeUndefined();
  });
});
