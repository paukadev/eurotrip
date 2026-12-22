import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase/firestore", () => ({
  doc: vi.fn((_db: unknown, ...caminho: string[]) => caminho.join("/")),
  getDoc: vi.fn(),
}));
vi.mock("./firebase", () => ({ db: {} }));

import * as firestore from "firebase/firestore";
import { lerAutorizados } from "./autorizados";
import { ErroLembrete } from "./googleCalendarApi";

const mFirestore = vi.mocked(firestore);

function documento(dados: Record<string, unknown> | null) {
  return { exists: () => dados !== null, data: () => dados ?? undefined } as unknown as Awaited<
    ReturnType<typeof firestore.getDoc>
  >;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("lerAutorizados", () => {
  it("lê config/autorizados e normaliza os e-mails", async () => {
    mFirestore.getDoc.mockResolvedValueOnce(
      documento({ emails: [" Ana@Example.com ", "bia@example.com", "ana@example.com", "", 42] }),
    );
    await expect(lerAutorizados()).resolves.toEqual(["ana@example.com", "bia@example.com"]);
    expect(mFirestore.doc).toHaveBeenCalledWith({}, "config", "autorizados");
  });

  it("devolve lista vazia quando o documento não existe ou não tem emails", async () => {
    mFirestore.getDoc.mockResolvedValueOnce(documento(null));
    await expect(lerAutorizados()).resolves.toEqual([]);
    mFirestore.getDoc.mockResolvedValueOnce(documento({}));
    await expect(lerAutorizados()).resolves.toEqual([]);
  });

  it("transforma permissão negada em sem-acesso", async () => {
    mFirestore.getDoc.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "permission-denied" }));
    await expect(lerAutorizados()).rejects.toMatchObject({ motivo: "sem-acesso" });
  });

  it("transforma outros erros em falhou", async () => {
    mFirestore.getDoc.mockRejectedValueOnce(new Error("rede"));
    const erro = await lerAutorizados().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroLembrete);
    expect(erro).toMatchObject({ motivo: "falhou" });
  });
});
