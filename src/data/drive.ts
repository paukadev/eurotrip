import { driveConfig } from "./driveConfig";
import { descartarToken, obterToken } from "./googleToken";

export const LIMITE_BYTES = 25 * 1024 * 1024;

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

export interface DriveDeps {
  fetch: typeof fetch;
  obterToken: () => Promise<string>;
  descartarToken: () => void;
  pastaId: string;
}

export class ErroDrive extends Error {
  constructor(public status: number) {
    super(`O Drive respondeu ${status}.`);
    this.name = "ErroDrive";
  }
}

function depsPadrao(): DriveDeps {
  if (!driveConfig) throw new Error("Drive não configurado.");
  return {
    fetch: (...args) => fetch(...args),
    obterToken,
    descartarToken,
    pastaId: driveConfig.pastaId,
  };
}

/** Chama o Drive com o token; um 401 renova o token e repete uma única vez. */
async function chamar(
  deps: DriveDeps,
  url: string,
  init: { method: string; headers?: Record<string, string>; body?: BodyInit },
): Promise<Response> {
  const tentar = async () =>
    deps.fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${await deps.obterToken()}` },
    });
  let resposta = await tentar();
  if (resposta.status === 401) {
    deps.descartarToken();
    resposta = await tentar();
  }
  if (!resposta.ok) throw new ErroDrive(resposta.status);
  return resposta;
}

export async function enviarArquivo(arquivo: File, deps: DriveDeps = depsPadrao()): Promise<{ driveId: string }> {
  if (arquivo.size > LIMITE_BYTES) throw new Error("O arquivo passa de 25 MB.");
  const mimeType = arquivo.type || "application/octet-stream";

  const inicio = await chamar(deps, `${UPLOAD}/files?uploadType=resumable&supportsAllDrives=true&fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mimeType },
    body: JSON.stringify({ name: arquivo.name, parents: [deps.pastaId], mimeType }),
  });
  const sessao = inicio.headers.get("Location");
  if (!sessao) throw new ErroDrive(0);

  const fim = await chamar(deps, sessao, { method: "PUT", headers: { "Content-Type": mimeType }, body: arquivo });
  const dados = (await fim.json()) as { id?: unknown };
  if (typeof dados.id !== "string" || dados.id === "") throw new ErroDrive(0);
  return { driveId: dados.id };
}

export async function baixarArquivo(driveId: string, deps: DriveDeps = depsPadrao()): Promise<Blob> {
  const resposta = await chamar(
    deps,
    `${API}/files/${encodeURIComponent(driveId)}?alt=media&supportsAllDrives=true`,
    { method: "GET" },
  );
  return resposta.blob();
}
