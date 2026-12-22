import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Glyph, anexoGlyph } from "./glyphs";

describe("anexoGlyph", () => {
  it.each([
    ["Passagem", "route"],
    ["Hospedagem", "bed"],
    ["Ingressos", "ticket"],
    ["Outros", "doc"],
  ] as const)("%s → %s", (tipo, glifo) => {
    expect(anexoGlyph(tipo)).toBe(glifo);
  });
});

describe("Glyph novos", () => {
  it.each(["bed", "doc", "eye", "download"] as const)("%s desenha um svg decorativo", (nome) => {
    const { container } = render(<Glyph name={nome} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg?.childNodes.length).toBeGreaterThan(0);
  });
});
