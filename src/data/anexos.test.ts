import { describe, expect, it, vi } from "vitest";
import { TIPOS_ANEXO, normalizarTipo, ouvirAnexos } from "./anexos";

describe("normalizarTipo", () => {
  it.each(TIPOS_ANEXO)("mantém %s", (tipo) => {
    expect(normalizarTipo(tipo)).toBe(tipo);
  });

  it.each(["Foto", "", 3, undefined, "passagem"])("trata %s como Outros", (valor) => {
    expect(normalizarTipo(valor)).toBe("Outros");
  });

  it("lista os quatro tipos na ordem do formulário", () => {
    expect(TIPOS_ANEXO).toEqual(["Passagem", "Hospedagem", "Ingressos", "Outros"]);
  });
});

describe("ouvirAnexos sem Firebase", () => {
  it("avisa o erro e devolve um cancelamento inofensivo", () => {
    const onErro = vi.fn();
    const parar = ouvirAnexos("praga", vi.fn(), onErro);
    expect(onErro).toHaveBeenCalledWith(expect.objectContaining({ message: "Documentos não configurados." }));
    expect(() => parar()).not.toThrow();
  });
});
