// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { ErroDrive, LIMITE_BYTES, baixarArquivo, enviarArquivo, type DriveDeps } from "./drive";

// Os testes passam pelo type-check do `npm run build` (tsconfig.app.json inclui src): mocks tipados.
type Deps = DriveDeps & {
  fetch: ReturnType<typeof vi.fn<typeof fetch>>;
  descartarToken: ReturnType<typeof vi.fn<() => void>>;
};

function deps(respostas: Response[], tokens = ["t1", "t2"]): Deps {
  const fila = [...respostas];
  const filaTokens = [...tokens];
  return {
    fetch: vi.fn<typeof fetch>(async () => {
      const proxima = fila.shift();
      if (!proxima) throw new Error("fetch a mais");
      return proxima;
    }),
    obterToken: async () => filaTokens[0],
    descartarToken: vi.fn<() => void>(() => {
      filaTokens.shift();
    }),
    pastaId: "pasta",
  };
}

function chamada(d: Deps, indice: number) {
  const [url, init] = d.fetch.mock.calls[indice];
  return {
    url: String(url),
    init: init as { method: string; headers: Record<string, string>; body?: unknown },
  };
}

function inicioOk() {
  return new Response(null, { status: 200, headers: { Location: "https://upload.example/sessao" } });
}

const pdf = () => new File(["%PDF"], "[Hotel]Budapest.pdf", { type: "application/pdf" });

describe("enviarArquivo", () => {
  it("abre a sessão resumable na pasta e envia o conteúdo", async () => {
    const d = deps([inicioOk(), new Response(JSON.stringify({ id: "drive-1" }))]);
    await expect(enviarArquivo(pdf(), d)).resolves.toEqual({ driveId: "drive-1" });

    const inicio = chamada(d, 0);
    expect(inicio.url).toBe(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id",
    );
    expect(inicio.init.method).toBe("POST");
    expect(inicio.init.headers.Authorization).toBe("Bearer t1");
    expect(inicio.init.headers["X-Upload-Content-Type"]).toBe("application/pdf");
    expect(JSON.parse(String(inicio.init.body))).toEqual({
      name: "[Hotel]Budapest.pdf",
      parents: ["pasta"],
      mimeType: "application/pdf",
    });

    const conteudo = chamada(d, 1);
    expect(conteudo.url).toBe("https://upload.example/sessao");
    expect(conteudo.init.method).toBe("PUT");
    expect(conteudo.init.body).toBeInstanceOf(File);
  });

  it("recusa arquivo acima de 25 MB sem chamar a rede", async () => {
    const grande = pdf();
    Object.defineProperty(grande, "size", { value: LIMITE_BYTES + 1 });
    const d = deps([]);
    await expect(enviarArquivo(grande, d)).rejects.toThrow("25 MB");
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("com 401, descarta o token e repete uma vez com o novo", async () => {
    const d = deps([new Response(null, { status: 401 }), inicioOk(), new Response(JSON.stringify({ id: "x" }))]);
    await enviarArquivo(pdf(), d);
    expect(d.descartarToken).toHaveBeenCalledTimes(1);
    expect(chamada(d, 1).init.headers.Authorization).toBe("Bearer t2");
  });

  it("dois 401 seguidos viram erro", async () => {
    const d = deps([new Response(null, { status: 401 }), new Response(null, { status: 401 })]);
    await expect(enviarArquivo(pdf(), d)).rejects.toMatchObject({ status: 401 });
  });

  it.each([403, 500])("status %i vira ErroDrive", async (status) => {
    const d = deps([new Response(null, { status })]);
    const erro = await enviarArquivo(pdf(), d).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDrive);
    expect((erro as ErroDrive).status).toBe(status);
  });

  it("sem Location na resposta de início, falha", async () => {
    const d = deps([new Response(null, { status: 200 })]);
    await expect(enviarArquivo(pdf(), d)).rejects.toBeInstanceOf(ErroDrive);
  });
});

describe("baixarArquivo", () => {
  it("busca o conteúdo com alt=media e devolve o blob", async () => {
    const d = deps([new Response("conteudo", { status: 200 })]);
    const blob = await baixarArquivo("drive-1", d);
    expect(await blob.text()).toBe("conteudo");
    expect(chamada(d, 0).url).toBe(
      "https://www.googleapis.com/drive/v3/files/drive-1?alt=media&supportsAllDrives=true",
    );
    expect(chamada(d, 0).init.headers.Authorization).toBe("Bearer t1");
  });
});
