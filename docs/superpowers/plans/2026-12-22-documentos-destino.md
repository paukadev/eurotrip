# Documentos por destino — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No fim de cada página de destino, uma seção "Documentos" onde quem tem e-mail autorizado anexa arquivos (Passagem, Hospedagem, Ingressos, Outros) ao Google Drive, com registro no Firestore e botões Visualizar e Baixar.

**Architecture:** O Firebase Auth (login Google) identifica a pessoa, e as regras do Firestore liberam a subcoleção `destinos/{slug}/anexos` só para os e-mails de `config/autorizados`. O token do Drive vem do Google Identity Services (`googleToken.ts`), e as chamadas à API REST v3 do Drive ficam em `drive.ts`. A UI tem três componentes: `DocumentsSection`, que cuida do estado de acesso, `DocumentForm` e `DocumentList`.

**Tech Stack:** React 18 + TypeScript + Vite, CSS Modules, Firebase JS SDK 13 (`firebase/auth`, `firebase/firestore`), Google Identity Services (script `https://accounts.google.com/gsi/client`), Vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-22-documentos-destino-design.md`

## Global Constraints

- Tipos de anexo, exatamente: `"Passagem" | "Hospedagem" | "Ingressos" | "Outros"`.
- Campos do registro, exatamente: `nome`, `tipo`, `driveId`, `enviadoEm` (`serverTimestamp()`).
- Caminho: `destinos/{slug}/anexos/{autoId}`, com `slug = stay.slug`.
- Limite de arquivo: `25 * 1024 * 1024` bytes. `accept=".pdf,image/*"`.
- Escopos do Drive: `https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly`.
- Variáveis: `VITE_GOOGLE_CLIENT_ID`, `VITE_DRIVE_PASTA_ID` (valor real `1GvbsLXebT1FMxHNgb1GuRTwllSEMttmT`).
- Toda chamada ao Drive leva `supportsAllDrives=true`.
- Textos de interface em pt-BR, exatamente como no spec ("Entrar com Google", "Anexar", "Enviando…", "Nenhum documento anexado.", mensagens de erro).
- UI: só tokens de `src/index.css` (sem hex nos componentes); alvos de toque ≥ 44px; transições desligadas em `prefers-reduced-motion`; um único acento âmbar. Ler `.interface-design/system.md` antes de mexer em CSS.
- Os testes nunca tocam a rede, o Firestore real ou o Google.
- Verificação de cada task: `npm run test`; na última, também `npm run build`.
- Mensagens de commit em pt-BR, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/data/firebase.ts` (alterar) | Exportar também o `app` |
| `src/data/driveConfig.ts` (novo) | Ler as variáveis do Drive; `documentosConfigurado()` |
| `src/data/googleToken.ts` (novo) | Token OAuth do Drive via GIS, com cache |
| `src/data/drive.ts` (novo) | Upload resumable e download na API REST v3 |
| `src/data/auth.ts` (novo) | Login e logout com Google pelo Firebase Auth |
| `src/data/anexos.ts` (novo) | Tipos, leitura em tempo real e gravação dos registros |
| `src/components/destination/glyphs.tsx` (alterar) | Glifos `bed`, `doc`, `eye`, `download`; `anexoGlyph` |
| `src/components/destination/DocumentsSection.tsx` (novo) | Seção, estados de acesso e rodapé |
| `src/components/destination/DocumentForm.tsx` (novo) | Formulário de envio |
| `src/components/destination/DocumentList.tsx` (novo) | Lista com Visualizar e Baixar |
| `src/components/destination/DocumentsSection.module.css` (novo) | Estilos das três partes |
| `src/pages/DestinationPage.tsx` (alterar) | Renderizar a seção |
| `firestore.rules`, `vite.config.ts`, `playwright.config.ts`, `README.md`, `.interface-design/system.md` (alterar) | Regras, ambiente de teste, documentação |

---

### Task 1: Configuração (Firebase `app` + variáveis do Drive)

**Files:**
- Modify: `src/data/firebase.ts`
- Create: `src/data/driveConfig.ts`
- Modify: `vite.config.ts` (bloco `test.env`)
- Modify: `playwright.config.ts` (bloco `webServer.env`)
- Test: `src/data/driveConfig.test.ts`

**Interfaces:**
- Produces:
  - `firebase.ts`: `export const app: FirebaseApp | null`; `db` continua `Firestore | null`.
  - `driveConfig.ts`: `export interface DriveConfig { clientId: string; pastaId: string }`, `export function lerDriveConfig(env: Record<string, unknown>): DriveConfig | null`, `export const driveConfig: DriveConfig | null`, `export function documentosConfigurado(): boolean`.

- [ ] **Step 1: Write the failing test** — `src/data/driveConfig.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { documentosConfigurado, driveConfig, lerDriveConfig } from "./driveConfig";

describe("lerDriveConfig", () => {
  it("monta a config com as duas variáveis, sem espaços nas pontas", () => {
    expect(lerDriveConfig({ VITE_GOOGLE_CLIENT_ID: " cid ", VITE_DRIVE_PASTA_ID: "pasta" })).toEqual({
      clientId: "cid",
      pastaId: "pasta",
    });
  });

  it.each(["VITE_GOOGLE_CLIENT_ID", "VITE_DRIVE_PASTA_ID"])("devolve null sem %s", (chave) => {
    const completo = { VITE_GOOGLE_CLIENT_ID: "cid", VITE_DRIVE_PASTA_ID: "pasta" };
    expect(lerDriveConfig({ ...completo, [chave]: undefined })).toBeNull();
    expect(lerDriveConfig({ ...completo, [chave]: "  " })).toBeNull();
  });
});

describe("documentosConfigurado", () => {
  it("é falso nos testes (variáveis zeradas no vite.config.ts)", () => {
    expect(driveConfig).toBeNull();
    expect(documentosConfigurado()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/driveConfig.test.ts`
Expected: FAIL — `Failed to resolve import "./driveConfig"`.

- [ ] **Step 3: Implement**

`src/data/firebase.ts` (substituir o arquivo inteiro):

```ts
import { initializeApp, type FirebaseApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig";

export { lerConfig } from "./firebaseConfig";

export const app: FirebaseApp | null = firebaseConfig ? initializeApp(firebaseConfig) : null;

export const db: Firestore | null = app ? getFirestore(app) : null;
```

`src/data/driveConfig.ts`:

```ts
import { firebaseConfig } from "./firebaseConfig";

export interface DriveConfig {
  clientId: string;
  pastaId: string;
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor.trim() : null;
}

export function lerDriveConfig(env: Record<string, unknown>): DriveConfig | null {
  const clientId = texto(env.VITE_GOOGLE_CLIENT_ID);
  const pastaId = texto(env.VITE_DRIVE_PASTA_ID);
  if (!clientId || !pastaId) return null;
  return { clientId, pastaId };
}

export const driveConfig = lerDriveConfig(import.meta.env);

/** A seção Documentos precisa do Firebase (login e registros) e do Drive (arquivos). */
export function documentosConfigurado(): boolean {
  return firebaseConfig !== null && driveConfig !== null;
}
```

`vite.config.ts`: dentro de `test.env`, depois de `VITE_FIREBASE_APP_ID: "",`, acrescentar:

```ts
      VITE_GOOGLE_CLIENT_ID: "",
      VITE_DRIVE_PASTA_ID: "",
```

`playwright.config.ts`: dentro de `webServer.env`, depois de `VITE_FIREBASE_APP_ID: "",`, acrescentar as mesmas duas linhas.

- [ ] **Step 4: Run tests**

Run: `npm run test`
Expected: PASS (todos, inclusive `firebase.test.ts`).

- [ ] **Step 5: Commit**

```bash
git add src/data/firebase.ts src/data/driveConfig.ts src/data/driveConfig.test.ts vite.config.ts playwright.config.ts
git commit -m "Lê a configuração do Drive e expõe o app do Firebase

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Token do Drive (Google Identity Services)

**Files:**
- Create: `src/data/googleToken.ts`
- Test: `src/data/googleToken.test.ts`

**Interfaces:**
- Consumes: `driveConfig` de `./driveConfig` (Task 1).
- Produces: `obterToken(): Promise<string>`, `tokenValido(): boolean`, `prepararToken(): void`, `descartarToken(): void`, `definirDicaDeLogin(email?: string): void`, `esquecerToken(): void`, `export const ESCOPOS_DRIVE: string`.

- [ ] **Step 1: Write the failing test** — `src/data/googleToken.test.ts`

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./driveConfig", () => ({ driveConfig: { clientId: "cid", pastaId: "pasta" } }));

import {
  ESCOPOS_DRIVE,
  definirDicaDeLogin,
  descartarToken,
  esquecerToken,
  obterToken,
  tokenValido,
} from "./googleToken";

type Resposta = { access_token?: string; expires_in?: number; error?: string };
let respostas: Resposta[];
const pedidos: { prompt?: string; login_hint?: string }[] = [];
const initTokenClient = vi.fn();

beforeEach(() => {
  respostas = [];
  pedidos.length = 0;
  initTokenClient.mockImplementation((config: { callback: (r: Resposta) => void }) => ({
    requestAccessToken: (opcoes: { prompt?: string; login_hint?: string }) => {
      pedidos.push(opcoes);
      config.callback(respostas.shift() ?? { error: "sem resposta" });
    },
  }));
  (window as unknown as { google: unknown }).google = { accounts: { oauth2: { initTokenClient } } };
});

afterEach(() => {
  esquecerToken();
  vi.useRealTimers();
  delete (window as unknown as { google?: unknown }).google;
});

describe("obterToken", () => {
  it("pede consentimento na primeira vez, com client id e os dois escopos", async () => {
    respostas.push({ access_token: "t1", expires_in: 3600 });
    await expect(obterToken()).resolves.toBe("t1");
    expect(initTokenClient).toHaveBeenCalledWith(expect.objectContaining({ client_id: "cid", scope: ESCOPOS_DRIVE }));
    expect(ESCOPOS_DRIVE).toBe(
      "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly",
    );
    expect(pedidos[0].prompt).toBe("consent");
  });

  it("usa o cache enquanto o token vale", async () => {
    respostas.push({ access_token: "t1", expires_in: 3600 });
    await obterToken();
    await expect(obterToken()).resolves.toBe("t1");
    expect(pedidos).toHaveLength(1);
    expect(tokenValido()).toBe(true);
  });

  it("renova sem janela de consentimento depois de descartar, com a dica de login", async () => {
    definirDicaDeLogin("ana@example.com");
    respostas.push({ access_token: "t1", expires_in: 3600 }, { access_token: "t2", expires_in: 3600 });
    await obterToken();
    descartarToken();
    expect(tokenValido()).toBe(false);
    await expect(obterToken()).resolves.toBe("t2");
    expect(pedidos[1]).toEqual({ prompt: "", login_hint: "ana@example.com" });
  });

  it("considera vencido a menos de 60 s do fim", async () => {
    vi.useFakeTimers();
    respostas.push({ access_token: "t1", expires_in: 100 });
    await obterToken();
    vi.advanceTimersByTime(41_000);
    expect(tokenValido()).toBe(false);
  });

  it("rejeita quando o Google devolve erro", async () => {
    respostas.push({ error: "access_denied" });
    await expect(obterToken()).rejects.toThrow("access_denied");
    expect(tokenValido()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/googleToken.test.ts`
Expected: FAIL — `Failed to resolve import "./googleToken"`.

- [ ] **Step 3: Implement** — `src/data/googleToken.ts`

```ts
import { driveConfig } from "./driveConfig";

export const ESCOPOS_DRIVE =
  "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly";

const SCRIPT_GIS = "https://accounts.google.com/gsi/client";
const MARGEM_MS = 60_000;

interface RespostaToken {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}

interface ClienteToken {
  requestAccessToken(opcoes?: { prompt?: string; login_hint?: string }): void;
}

interface GoogleOAuth {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (resposta: RespostaToken) => void;
        error_callback?: (erro: { type?: string }) => void;
      }): ClienteToken;
    };
  };
}

function google(): GoogleOAuth | undefined {
  return (window as unknown as { google?: GoogleOAuth }).google;
}

let cache: { token: string; expiraEm: number } | null = null;
let consentido = false;
let dica: string | undefined;
let carregando: Promise<void> | null = null;

function carregarScript(): Promise<void> {
  if (google()?.accounts?.oauth2) return Promise.resolve();
  if (!carregando) {
    carregando = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_GIS;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        carregando = null;
        reject(new Error("Não foi possível carregar o login do Google."));
      };
      document.head.appendChild(script);
    });
  }
  return carregando;
}

/** Baixa o script do GIS antes do primeiro toque, para a janela do token abrir dentro do gesto. */
export function prepararToken(): void {
  void carregarScript().catch(() => {});
}

export function tokenValido(): boolean {
  return cache !== null && Date.now() < cache.expiraEm - MARGEM_MS;
}

export function descartarToken(): void {
  cache = null;
}

export function definirDicaDeLogin(email?: string): void {
  dica = email;
}

export function esquecerToken(): void {
  cache = null;
  consentido = false;
  dica = undefined;
}

export async function obterToken(): Promise<string> {
  if (cache && tokenValido()) return cache.token;
  if (!driveConfig) throw new Error("Drive não configurado.");
  const { clientId } = driveConfig;
  await carregarScript();
  const gis = google();
  if (!gis) throw new Error("Login do Google indisponível.");

  return new Promise<string>((resolve, reject) => {
    const cliente = gis.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: ESCOPOS_DRIVE,
      callback: (resposta) => {
        if (!resposta.access_token) {
          reject(new Error(resposta.error ?? "Token do Drive não recebido."));
          return;
        }
        const segundos = Number(resposta.expires_in ?? 3600);
        cache = { token: resposta.access_token, expiraEm: Date.now() + segundos * 1000 };
        consentido = true;
        resolve(resposta.access_token);
      },
      error_callback: (erro) => reject(new Error(erro.type ?? "Janela do Google fechada.")),
    });
    cliente.requestAccessToken(consentido ? { prompt: "", login_hint: dica } : { prompt: "consent", login_hint: dica });
  });
}
```

Observação: no teste "pede consentimento na primeira vez", `pedidos[0]` é `{ prompt: "consent", login_hint: undefined }`; o teste confere só o `prompt`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/data/googleToken.test.ts`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```bash
git add src/data/googleToken.ts src/data/googleToken.test.ts
git commit -m "Obtém o token do Drive pelo Google Identity Services

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Cliente do Drive (upload resumable e download)

**Files:**
- Create: `src/data/drive.ts`
- Test: `src/data/drive.test.ts`

**Interfaces:**
- Consumes: `driveConfig` (Task 1); `obterToken`, `descartarToken` (Task 2).
- Produces:
  - `export const LIMITE_BYTES = 25 * 1024 * 1024`
  - `export interface DriveDeps { fetch: typeof fetch; obterToken: () => Promise<string>; descartarToken: () => void; pastaId: string }`
  - `export class ErroDrive extends Error { status: number }`
  - `export function enviarArquivo(arquivo: File, deps?: DriveDeps): Promise<{ driveId: string }>`
  - `export function baixarArquivo(driveId: string, deps?: DriveDeps): Promise<Blob>`

- [ ] **Step 1: Write the failing test** — `src/data/drive.test.ts`

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/drive.test.ts`
Expected: FAIL — `Failed to resolve import "./drive"`.

- [ ] **Step 3: Implement** — `src/data/drive.ts`

```ts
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
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/data/drive.test.ts`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add src/data/drive.ts src/data/drive.test.ts
git commit -m "Envia e baixa arquivos da pasta compartilhada do Drive

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Login (Firebase Auth) e registros de anexos (Firestore)

**Files:**
- Create: `src/data/auth.ts`
- Create: `src/data/anexos.ts`
- Test: `src/data/anexos.test.ts`

**Interfaces:**
- Consumes: `app`, `db` (Task 1); `definirDicaDeLogin`, `esquecerToken` (Task 2).
- Produces:
  - `auth.ts`: `export interface Usuario { email: string }`, `ouvirUsuario(cb: (u: Usuario | null) => void): () => void`, `entrar(): Promise<void>`, `sair(): Promise<void>`.
  - `anexos.ts`: `export type TipoAnexo = "Passagem" | "Hospedagem" | "Ingressos" | "Outros"`, `export const TIPOS_ANEXO: TipoAnexo[]`, `export interface Anexo { id: string; nome: string; tipo: TipoAnexo; driveId: string }`, `export type ErroAnexos = Error & { code?: string }`, `normalizarTipo(valor: unknown): TipoAnexo`, `ouvirAnexos(slug: string, onDados: (anexos: Anexo[]) => void, onErro: (erro: ErroAnexos) => void): () => void`, `registrarAnexo(slug: string, dados: Omit<Anexo, "id">): Promise<void>`.

Os wrappers finos do Firebase (`auth.ts`, `ouvirAnexos`, `registrarAnexo`) não têm teste unitário, seguindo o padrão do `financeiro.ts`. Eles são exercitados pelos testes de componente com `vi.mock` e pelo teste manual da Task 8.

- [ ] **Step 1: Write the failing test** — `src/data/anexos.test.ts`

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/anexos.test.ts`
Expected: FAIL — `Failed to resolve import "./anexos"`.

- [ ] **Step 3: Implement**

`src/data/anexos.ts`:

```ts
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

export type TipoAnexo = "Passagem" | "Hospedagem" | "Ingressos" | "Outros";

export const TIPOS_ANEXO: TipoAnexo[] = ["Passagem", "Hospedagem", "Ingressos", "Outros"];

export interface Anexo {
  id: string;
  nome: string;
  tipo: TipoAnexo;
  driveId: string;
}

export type ErroAnexos = Error & { code?: string };

export function normalizarTipo(valor: unknown): TipoAnexo {
  return TIPOS_ANEXO.find((tipo) => tipo === valor) ?? "Outros";
}

function colecao(slug: string) {
  if (!db) throw new Error("Documentos não configurados.");
  return collection(db, "destinos", slug, "anexos");
}

/** Assina os anexos do destino, do mais antigo ao mais novo. Sem permissão, `onErro` recebe code "permission-denied". */
export function ouvirAnexos(
  slug: string,
  onDados: (anexos: Anexo[]) => void,
  onErro: (erro: ErroAnexos) => void,
): () => void {
  if (!db) {
    onErro(new Error("Documentos não configurados."));
    return () => {};
  }
  return onSnapshot(
    query(colecao(slug), orderBy("enviadoEm")),
    (snapshot) => {
      onDados(
        snapshot.docs.map((documento) => {
          const dados = documento.data();
          return {
            id: documento.id,
            nome: String(dados.nome ?? ""),
            tipo: normalizarTipo(dados.tipo),
            driveId: String(dados.driveId ?? ""),
          };
        }),
      );
    },
    onErro,
  );
}

export async function registrarAnexo(slug: string, dados: Omit<Anexo, "id">): Promise<void> {
  await addDoc(colecao(slug), {
    nome: dados.nome,
    tipo: dados.tipo,
    driveId: dados.driveId,
    enviadoEm: serverTimestamp(),
  });
}
```

`src/data/auth.ts`:

```ts
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { app } from "./firebase";
import { definirDicaDeLogin, esquecerToken } from "./googleToken";

export interface Usuario {
  email: string;
}

export function ouvirUsuario(cb: (usuario: Usuario | null) => void): () => void {
  if (!app) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(getAuth(app), (user) => {
    const email = user?.email ?? null;
    definirDicaDeLogin(email ?? undefined);
    cb(email ? { email } : null);
  });
}

export async function entrar(): Promise<void> {
  if (!app) throw new Error("Firebase não configurado.");
  await signInWithPopup(getAuth(app), new GoogleAuthProvider());
}

export async function sair(): Promise<void> {
  esquecerToken();
  if (app) await signOut(getAuth(app));
}
```

- [ ] **Step 4: Run tests**

Run: `npm run test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/data/auth.ts src/data/anexos.ts src/data/anexos.test.ts
git commit -m "Adiciona login com Google e os registros de anexos por destino

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Glifos novos e `anexoGlyph`

**Files:**
- Modify: `src/components/destination/glyphs.tsx`
- Test: `src/components/destination/glyphs.test.tsx`

**Interfaces:**
- Consumes: `type TipoAnexo` (Task 4).
- Produces: `export type GlyphName` (agora exportado, com `"bed" | "doc" | "eye" | "download"`), `export function anexoGlyph(tipo: TipoAnexo): GlyphName`.

- [ ] **Step 1: Write the failing test** — `src/components/destination/glyphs.test.tsx`

```tsx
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/destination/glyphs.test.tsx`
Expected: FAIL — `anexoGlyph` não exportado / tipo de glifo inválido.

- [ ] **Step 3: Implement** em `src/components/destination/glyphs.tsx`

No topo, acrescentar o import:

```tsx
import type { TipoAnexo } from "../../data/anexos";
```

Trocar a linha do tipo por:

```tsx
export type GlyphName =
  | "train" | "bus" | "plane" | "meal" | "walk" | "ticket" | "route" | "dot" | "bell"
  | "bed" | "doc" | "eye" | "download";
```

Em `PATHS`, depois da entrada `bell`, acrescentar:

```tsx
  bed: (
    <>
      <path d="M1.75 3.25v9.5" />
      <path d="M1.75 9.25h12.5v3.5" />
      <path d="M7.25 9.25V5.5h5a2 2 0 0 1 2 2v1.75" />
      <circle cx="4.5" cy="7" r="1.25" />
    </>
  ),
  doc: (
    <>
      <path d="M3.75 1.75h5.5l3 3v9.5h-8.5z" />
      <path d="M9.25 1.75v3h3" />
      <path d="M6 8.25h4M6 10.75h4" />
    </>
  ),
  eye: (
    <>
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  download: (
    <>
      <path d="M8 2v8.5" />
      <path d="M4.75 7.5 8 10.75l3.25-3.25" />
      <path d="M2.75 13.75h10.5" />
    </>
  ),
```

No fim do arquivo:

```tsx
/** Tipo do anexo → glifo do chip na lista de documentos. */
export function anexoGlyph(tipo: TipoAnexo): GlyphName {
  switch (tipo) {
    case "Passagem":
      return "route";
    case "Hospedagem":
      return "bed";
    case "Ingressos":
      return "ticket";
    default:
      return "doc";
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npm run test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/destination/glyphs.tsx src/components/destination/glyphs.test.tsx
git commit -m "Adiciona glifos de cama, documento, olho e download

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Seção Documentos — estados de acesso, lista e estilos

**Files:**
- Create: `src/components/destination/DocumentsSection.tsx`
- Create: `src/components/destination/DocumentList.tsx` (só a lista nesta task; as ações entram na Task 8)
- Create: `src/components/destination/DocumentsSection.module.css`
- Test: `src/components/destination/DocumentsSection.test.tsx`

**Interfaces:**
- Consumes: `documentosConfigurado` (T1); `ouvirUsuario`, `entrar`, `sair`, `Usuario` (T4); `ouvirAnexos`, `Anexo`, `ErroAnexos` (T4); `prepararToken` (T2); `Glyph`, `anexoGlyph` (T5).
- Produces: `export function DocumentsSection({ slug }: { slug: string })`; `export function DocumentList({ anexos }: { anexos: Anexo[] })`. Na Task 7 entra `<DocumentForm slug={slug} />` no mesmo lugar marcado abaixo.

- [ ] **Step 1: Write the failing test** — `src/components/destination/DocumentsSection.test.tsx`

```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import * as auth from "../../data/auth";
import * as anexos from "../../data/anexos";
import * as config from "../../data/driveConfig";
import type { Anexo, ErroAnexos } from "../../data/anexos";
import { DocumentsSection } from "./DocumentsSection";

vi.mock("../../data/driveConfig", () => ({ documentosConfigurado: vi.fn() }));
vi.mock("../../data/auth", () => ({ ouvirUsuario: vi.fn(), entrar: vi.fn(), sair: vi.fn() }));
vi.mock("../../data/anexos", async (original) => ({
  ...(await original<typeof import("../../data/anexos")>()),
  ouvirAnexos: vi.fn(),
  registrarAnexo: vi.fn(),
}));
vi.mock("../../data/googleToken", () => ({
  prepararToken: vi.fn(),
  tokenValido: vi.fn(() => true),
  obterToken: vi.fn(),
}));
vi.mock("../../data/drive", async (original) => ({
  ...(await original<typeof import("../../data/drive")>()),
  enviarArquivo: vi.fn(),
  baixarArquivo: vi.fn(),
}));

const mAuth = vi.mocked(auth);
const mAnexos = vi.mocked(anexos);
const mConfig = vi.mocked(config);

const LISTA: Anexo[] = [
  { id: "a1", nome: "[Trem]Berlim-Praga.pdf", tipo: "Passagem", driveId: "d1" },
  { id: "a2", nome: "[Hotel]Praga.pdf", tipo: "Hospedagem", driveId: "d2" },
];

function logado(email = "ana@example.com") {
  mAuth.ouvirUsuario.mockImplementation((cb) => {
    cb({ email });
    return () => {};
  });
}

function anonimo() {
  mAuth.ouvirUsuario.mockImplementation((cb) => {
    cb(null);
    return () => {};
  });
}

function anexosEmitem(lista: Anexo[]) {
  mAnexos.ouvirAnexos.mockImplementation((_slug, onDados) => {
    onDados(lista);
    return () => {};
  });
}

function anexosFalham(code?: string) {
  mAnexos.ouvirAnexos.mockImplementation((_slug, _onDados, onErro) => {
    const erro: ErroAnexos = Object.assign(new Error("x"), { code });
    onErro(erro);
    return () => {};
  });
}

beforeEach(() => {
  mConfig.documentosConfigurado.mockReturnValue(true);
  mAuth.entrar.mockResolvedValue(undefined);
  mAuth.sair.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("DocumentsSection — acesso", () => {
  it("sem configuração mostra o aviso", () => {
    mConfig.documentosConfigurado.mockReturnValue(false);
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByRole("heading", { name: "Documentos" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Documentos não configurados");
  });

  it("sem login pede para entrar com Google e não lê anexos", () => {
    anonimo();
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("Entre com sua conta Google para ver os documentos.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(mAuth.entrar).toHaveBeenCalled();
    expect(mAnexos.ouvirAnexos).not.toHaveBeenCalled();
  });

  it("falha ao entrar mostra alerta; janela fechada pela pessoa não", async () => {
    anonimo();
    mAuth.entrar.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "auth/popup-closed-by-user" }));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    await Promise.resolve();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    mAuth.entrar.mockRejectedValueOnce(new Error("rede"));
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível entrar. Tente de novo.");
  });

  it("logado sem permissão mostra que a conta não tem acesso e permite sair", () => {
    logado("bia@example.com");
    anexosFalham("permission-denied");
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("Esta conta não tem acesso aos documentos.")).toBeInTheDocument();
    expect(screen.getByText("bia@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(mAuth.sair).toHaveBeenCalled();
  });

  it("outro erro de leitura mostra aviso de falha", () => {
    logado();
    anexosFalham("unavailable");
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os documentos agora.");
  });
});

describe("DocumentsSection — lista", () => {
  it("assina os anexos do slug e lista nome, tipo e ações", () => {
    logado();
    anexosEmitem(LISTA);
    render(<DocumentsSection slug="praga" />);
    expect(mAnexos.ouvirAnexos).toHaveBeenCalledWith("praga", expect.any(Function), expect.any(Function));
    const itens = screen.getAllByRole("listitem");
    expect(itens).toHaveLength(2);
    expect(itens[0]).toHaveTextContent("[Trem]Berlim-Praga.pdf");
    expect(itens[0]).toHaveTextContent("Passagem");
    expect(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar [Hotel]Praga.pdf" })).toBeInTheDocument();
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
  });

  it("lista vazia mostra a mensagem", () => {
    logado();
    anexosEmitem([]);
    render(<DocumentsSection slug="praga" />);
    expect(screen.getByText("Nenhum documento anexado.")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/destination/DocumentsSection.test.tsx`
Expected: FAIL — `Failed to resolve import "./DocumentsSection"`.

- [ ] **Step 3: Implement**

`src/components/destination/DocumentsSection.tsx`:

```tsx
import { useEffect, useState } from "react";
import { entrar, ouvirUsuario, sair, type Usuario } from "../../data/auth";
import { ouvirAnexos, type Anexo } from "../../data/anexos";
import { documentosConfigurado } from "../../data/driveConfig";
import { prepararToken } from "../../data/googleToken";
import { WarningNotice } from "../WarningNotice";
import { DocumentList } from "./DocumentList";
import styles from "./DocumentsSection.module.css";

type Sessao = { fase: "carregando" } | { fase: "anonimo" } | { fase: "logado"; usuario: Usuario };
type Lista = { fase: "carregando" } | { fase: "negado" } | { fase: "falhou" } | { fase: "pronta"; anexos: Anexo[] };

export function DocumentsSection({ slug }: { slug: string }) {
  return (
    <section>
      <h2>Documentos</h2>
      {documentosConfigurado() ? (
        <Conteudo slug={slug} />
      ) : (
        <WarningNotice
          warnings={[
            "Documentos não configurados: defina VITE_FIREBASE_*, VITE_GOOGLE_CLIENT_ID e VITE_DRIVE_PASTA_ID.",
          ]}
        />
      )}
    </section>
  );
}

function Conteudo({ slug }: { slug: string }) {
  const [sessao, setSessao] = useState<Sessao>({ fase: "carregando" });

  useEffect(
    () => ouvirUsuario((usuario) => setSessao(usuario ? { fase: "logado", usuario } : { fase: "anonimo" })),
    [],
  );

  if (sessao.fase === "carregando") return null;
  if (sessao.fase === "anonimo") return <Bloqueado />;
  return <Logado key={sessao.usuario.email} slug={slug} usuario={sessao.usuario} />;
}

function Bloqueado() {
  const [erro, setErro] = useState<string | null>(null);

  async function clicar() {
    setErro(null);
    try {
      await entrar();
    } catch (e) {
      if ((e as { code?: string }).code === "auth/popup-closed-by-user") return;
      setErro("Não foi possível entrar. Tente de novo.");
    }
  }

  return (
    <div className={styles.painel}>
      <span className={styles.estacao} aria-hidden="true" />
      <p>Entre com sua conta Google para ver os documentos.</p>
      <button type="button" className={styles.botao} onClick={() => void clicar()}>
        Entrar com Google
      </button>
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

function Logado({ slug, usuario }: { slug: string; usuario: Usuario }) {
  const [lista, setLista] = useState<Lista>({ fase: "carregando" });

  useEffect(
    () =>
      ouvirAnexos(
        slug,
        (anexos) => setLista({ fase: "pronta", anexos }),
        (erro) => setLista({ fase: erro.code === "permission-denied" ? "negado" : "falhou" }),
      ),
    [slug],
  );

  useEffect(() => {
    if (lista.fase === "pronta") prepararToken();
  }, [lista.fase]);

  if (lista.fase === "negado") {
    return (
      <div className={styles.painel}>
        <span className={styles.estacao} aria-hidden="true" />
        <p>Esta conta não tem acesso aos documentos.</p>
        <Rodape email={usuario.email} />
      </div>
    );
  }

  return (
    <>
      {lista.fase === "carregando" && (
        <p className={styles.vazio} role="status">
          Carregando documentos…
        </p>
      )}
      {lista.fase === "falhou" && <WarningNotice warnings={["Não foi possível carregar os documentos agora."]} />}
      {lista.fase === "pronta" && <DocumentList anexos={lista.anexos} />}
      {/* Task 7: <DocumentForm slug={slug} /> entra aqui, só quando lista.fase === "pronta". */}
      <Rodape email={usuario.email} />
    </>
  );
}

function Rodape({ email }: { email: string }) {
  return (
    <p className={styles.rodape}>
      <span className={styles.email}>{email}</span>
      <button type="button" className={styles.acaoTexto} onClick={() => void sair()}>
        Sair
      </button>
    </p>
  );
}
```

`src/components/destination/DocumentList.tsx` (sem handlers por enquanto):

```tsx
import type { Anexo } from "../../data/anexos";
import { Glyph, anexoGlyph } from "./glyphs";
import styles from "./DocumentsSection.module.css";

export function DocumentList({ anexos }: { anexos: Anexo[] }) {
  if (anexos.length === 0) return <p className={styles.vazio}>Nenhum documento anexado.</p>;

  return (
    <ul className={styles.lista}>
      {anexos.map((anexo) => (
        <li key={anexo.id} className={styles.item}>
          <span className={styles.chip}>
            <Glyph name={anexoGlyph(anexo.tipo)} />
          </span>
          <span className={styles.nome}>{anexo.nome}</span>
          <span className={styles.tipo}>{anexo.tipo}</span>
          <span className={styles.acoes}>
            <button type="button" className={styles.acao} aria-label={`Visualizar ${anexo.nome}`}>
              <Glyph name="eye" />
            </button>
            <button type="button" className={styles.acao} aria-label={`Baixar ${anexo.nome}`}>
              <Glyph name="download" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
```

`src/components/destination/DocumentsSection.module.css` (arquivo completo, já com as classes do formulário da Task 7):

```css
/* Locked / no-access panel: an unlit dashed station above quiet text */
.painel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-5) var(--sp-4);
  text-align: center;
  color: var(--text-2);
  font-size: 0.88rem;
  background: var(--surface-inset);
  border: 1px dashed var(--border-1);
  border-radius: var(--r-1);
}

.painel p {
  margin: 0;
}

.estacao {
  width: 0.9rem;
  height: 0.9rem;
  border: 2px dashed var(--border-3);
  border-radius: 999px;
}

.vazio {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-3);
}

/* --- List: data rows, grid glyph | name | type | actions --- */
.lista {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}

.item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-1) var(--sp-1) var(--sp-1) var(--sp-3);
  background: var(--surface-inset);
  border: 1px solid var(--border-1);
  border-radius: var(--r-1);
}

.chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  color: var(--text-3);
  border: 1px solid var(--border-3);
  border-radius: 999px;
}

.chip svg {
  width: 0.8rem;
  height: 0.8rem;
}

.nome {
  min-width: 0;
  color: var(--text-1);
  font-size: 0.88rem;
  overflow-wrap: anywhere;
}

.tipo {
  padding: 0.1rem var(--sp-2);
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--text-3);
  border: 1px solid var(--border-1);
  border-radius: 999px;
  white-space: nowrap;
}

.acoes {
  display: inline-flex;
}

/* Icon action: unlit by default, the lamp switches on under the finger (like the bell) */
.acao {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: 0;
  color: var(--text-3);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--r-1);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.acao svg {
  width: 1rem;
  height: 1rem;
}

.acao:hover:not(:disabled),
.acao:focus-visible {
  color: var(--accent-strong);
  background: var(--accent-dim);
  border-color: var(--accent-border);
  box-shadow: 0 0 12px -3px var(--accent-glow);
}

.acao:disabled {
  cursor: progress;
  color: var(--text-muted);
}

.acao[aria-busy="true"] svg {
  animation: pulso 1s ease-in-out infinite;
}

@keyframes pulso {
  50% {
    opacity: 0.35;
  }
}

.aviso {
  margin: var(--sp-2) 0 0;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--text-2);
}

/* --- Form: the Financeiro pattern --- */
.form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--sp-3);
  margin-top: var(--sp-5);
  padding-top: var(--sp-4);
  border-top: 1px solid var(--border-2);
}

.campo {
  flex: 1 1 9rem;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  font-size: 0.78rem;
  color: var(--text-2);
}

.campoLargo {
  flex: 3 1 16rem;
}

.campo input,
.campo select {
  width: 100%;
  min-height: 2.75rem;
  padding: var(--sp-2) var(--sp-3);
  font: inherit;
  font-size: 0.9rem;
  color: var(--text-1);
  background: var(--surface-inset);
  border: 1px solid var(--border-1);
  border-radius: var(--r-1);
  transition: border-color 0.15s ease;
}

.campo input::file-selector-button {
  margin-right: var(--sp-3);
  padding: var(--sp-1) var(--sp-3);
  font: inherit;
  color: var(--text-2);
  background: var(--surface-2);
  border: 1px solid var(--border-1);
  border-radius: var(--r-1);
  cursor: pointer;
}

.campo input:hover,
.campo select:hover {
  border-color: var(--border-3);
}

.campo input:focus-visible,
.campo select:focus-visible {
  border-color: var(--accent-border);
}

.botao {
  flex: 0 0 auto;
  min-height: 2.75rem;
  padding: var(--sp-2) var(--sp-5);
  font: inherit;
  font-weight: 600;
  color: var(--accent-strong);
  background: var(--accent-dim);
  border: 1px solid var(--accent-border);
  border-radius: var(--r-1);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;
}

.botao:hover:not(:disabled) {
  border-color: var(--accent);
}

.botao:disabled {
  color: var(--text-muted);
  cursor: progress;
}

/* Inline error: the WarningNotice look on its own line */
.erro {
  flex-basis: 100%;
  margin: var(--sp-2) 0 0;
  padding: var(--sp-2) var(--sp-3);
  font-size: 0.8rem;
  text-align: left;
  color: var(--warn);
  background: var(--warn-dim);
  border: 1px solid var(--warn-border);
  border-left-width: 3px;
  border-radius: var(--r-1);
}

.form .erro {
  margin: 0;
}

/* --- Footer: who is signed in, and a quiet way out --- */
.rodape {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--sp-2);
  margin: var(--sp-4) 0 0;
}

.painel .rodape {
  margin: 0;
  justify-content: center;
}

.email {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--text-3);
  overflow-wrap: anywhere;
}

.acaoTexto {
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: 0 var(--sp-3);
  font: inherit;
  font-size: 0.75rem;
  color: var(--text-3);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--r-1);
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease;
}

.acaoTexto:hover {
  color: var(--text-1);
  border-color: var(--border-3);
}

@media (max-width: 30rem) {
  .item {
    grid-template-columns: auto minmax(0, 1fr) auto;
    row-gap: 0;
  }

  .nome {
    grid-column: 2 / -1;
    padding-top: var(--sp-2);
  }

  .tipo {
    grid-column: 2;
    justify-self: start;
  }

  .botao {
    flex-basis: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .acao,
  .acaoTexto,
  .campo input,
  .campo select,
  .botao {
    transition: none;
  }

  .acao[aria-busy="true"] svg {
    animation: none;
  }
}
```

- [ ] **Step 4: Run tests**

Run: `npm run test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/destination/DocumentsSection.tsx src/components/destination/DocumentList.tsx src/components/destination/DocumentsSection.module.css src/components/destination/DocumentsSection.test.tsx
git commit -m "Mostra a seção Documentos com login e lista de anexos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Formulário de envio

**Files:**
- Create: `src/components/destination/DocumentForm.tsx`
- Modify: `src/components/destination/DocumentsSection.tsx` (renderizar o formulário)
- Test: `src/components/destination/DocumentsSection.test.tsx` (acrescentar `describe`)

**Interfaces:**
- Consumes: `TIPOS_ANEXO`, `TipoAnexo`, `registrarAnexo` (T4); `enviarArquivo`, `LIMITE_BYTES` (T3).
- Produces: `export function DocumentForm({ slug }: { slug: string })`.

- [ ] **Step 1: Write the failing test** — acrescentar ao fim de `DocumentsSection.test.tsx`

No topo do arquivo, acrescentar aos imports:

```tsx
import { waitFor } from "@testing-library/react";
import * as drive from "../../data/drive";
```

e, depois de `const mConfig = ...`:

```tsx
const mDrive = vi.mocked(drive);
```

No fim do arquivo:

```tsx
describe("DocumentsSection — envio", () => {
  function arquivo(nome = "[Hotel]Praga.pdf") {
    return new File(["%PDF"], nome, { type: "application/pdf" });
  }

  function preencher(tipo: string | null, file: File | null) {
    if (tipo !== null) fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: tipo } });
    if (file !== null) fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [file] } });
  }

  beforeEach(() => {
    logado();
    anexosEmitem(LISTA);
    mDrive.enviarArquivo.mockResolvedValue({ driveId: "novo-id" });
    mAnexos.registrarAnexo.mockResolvedValue(undefined);
  });

  it("oferece os quatro tipos e aceita PDF e imagens", () => {
    render(<DocumentsSection slug="praga" />);
    const opcoes = Array.from((screen.getByLabelText("Tipo") as HTMLSelectElement).options).map((o) => o.text);
    expect(opcoes).toEqual(["Escolha…", "Passagem", "Hospedagem", "Ingressos", "Outros"]);
    expect(screen.getByLabelText("Arquivo")).toHaveAttribute("accept", ".pdf,image/*");
  });

  it("sem tipo ou sem arquivo não envia", () => {
    render(<DocumentsSection slug="praga" />);
    preencher(null, arquivo());
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha o tipo do documento.");

    preencher("Hospedagem", null);
    fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [] } });
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha um arquivo.");
    expect(mDrive.enviarArquivo).not.toHaveBeenCalled();
  });

  it("arquivo acima de 25 MB não é enviado", () => {
    render(<DocumentsSection slug="praga" />);
    const grande = arquivo();
    Object.defineProperty(grande, "size", { value: drive.LIMITE_BYTES + 1 });
    preencher("Hospedagem", grande);
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("O arquivo passa de 25 MB.");
    expect(mDrive.enviarArquivo).not.toHaveBeenCalled();
  });

  it("envia ao Drive, registra nome, tipo e driveId e limpa o formulário", async () => {
    render(<DocumentsSection slug="praga" />);
    const file = arquivo();
    preencher("Hospedagem", file);
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("button", { name: "Enviando…" })).toBeDisabled();

    await waitFor(() =>
      expect(mAnexos.registrarAnexo).toHaveBeenCalledWith("praga", {
        nome: "[Hotel]Praga.pdf",
        tipo: "Hospedagem",
        driveId: "novo-id",
      }),
    );
    expect(mDrive.enviarArquivo).toHaveBeenCalledWith(file);
    await waitFor(() => expect(screen.getByLabelText("Tipo")).toHaveValue(""));
    expect((screen.getByLabelText("Arquivo") as HTMLInputElement).files?.length ?? 0).toBe(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("falha no Drive mostra alerta e não registra", async () => {
    mDrive.enviarArquivo.mockRejectedValue(new Error("403"));
    render(<DocumentsSection slug="praga" />);
    preencher("Passagem", arquivo());
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível enviar o arquivo ao Drive.");
    expect(mAnexos.registrarAnexo).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Anexar" })).toBeEnabled();
  });

  it("falha no registro avisa do arquivo órfão", async () => {
    mAnexos.registrarAnexo.mockRejectedValue(new Error("permission-denied"));
    render(<DocumentsSection slug="praga" />);
    preencher("Passagem", arquivo());
    fireEvent.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O arquivo foi para o Drive, mas não foi registrado. Avise quem cuida do banco.",
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/destination/DocumentsSection.test.tsx`
Expected: FAIL — `Unable to find a label with the text of: Tipo`.

- [ ] **Step 3: Implement**

`src/components/destination/DocumentForm.tsx`:

```tsx
import { useState, type FormEvent } from "react";
import { TIPOS_ANEXO, registrarAnexo, type TipoAnexo } from "../../data/anexos";
import { LIMITE_BYTES, enviarArquivo } from "../../data/drive";
import styles from "./DocumentsSection.module.css";

export function DocumentForm({ slug }: { slug: string }) {
  const [tipo, setTipo] = useState<TipoAnexo | "">("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [campoArquivo, setCampoArquivo] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!tipo) return setErro("Escolha o tipo do documento.");
    if (!arquivo) return setErro("Escolha um arquivo.");
    if (arquivo.size > LIMITE_BYTES) return setErro("O arquivo passa de 25 MB.");

    setErro(null);
    setEnviando(true);
    let driveId: string;
    try {
      ({ driveId } = await enviarArquivo(arquivo));
    } catch {
      setErro("Não foi possível enviar o arquivo ao Drive.");
      setEnviando(false);
      return;
    }
    try {
      await registrarAnexo(slug, { nome: arquivo.name, tipo, driveId });
      setTipo("");
      setArquivo(null);
      setCampoArquivo((n) => n + 1); // nova key zera o <input type="file">
    } catch {
      setErro("O arquivo foi para o Drive, mas não foi registrado. Avise quem cuida do banco.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar} noValidate>
      <label className={styles.campo}>
        <span>Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAnexo | "")}>
          <option value="">Escolha…</option>
          {TIPOS_ANEXO.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className={`${styles.campo} ${styles.campoLargo}`}>
        <span>Arquivo</span>
        <input
          key={campoArquivo}
          type="file"
          accept=".pdf,image/*"
          onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
        />
      </label>
      <button type="submit" className={styles.botao} disabled={enviando}>
        {enviando ? "Enviando…" : "Anexar"}
      </button>
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </form>
  );
}
```

Em `DocumentsSection.tsx`: acrescentar `import { DocumentForm } from "./DocumentForm";` e trocar a linha do comentário `{/* Task 7: … */}` por:

```tsx
      {lista.fase === "pronta" && <DocumentForm slug={slug} />}
```

- [ ] **Step 4: Run tests**

Run: `npm run test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/destination/DocumentForm.tsx src/components/destination/DocumentsSection.tsx src/components/destination/DocumentsSection.test.tsx
git commit -m "Permite anexar documentos ao destino pelo Drive

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Visualizar e Baixar

**Files:**
- Modify: `src/components/destination/DocumentList.tsx`
- Test: `src/components/destination/DocumentsSection.test.tsx` (acrescentar `describe`)

**Interfaces:**
- Consumes: `baixarArquivo` (T3); `tokenValido`, `obterToken` (T2).
- Produces: nada de novo; `DocumentList` mantém a mesma assinatura.

- [ ] **Step 1: Write the failing test** — acrescentar a `DocumentsSection.test.tsx`

No topo, acrescentar:

```tsx
import * as token from "../../data/googleToken";
```

e, depois de `const mDrive = ...`:

```tsx
const mToken = vi.mocked(token);
```

No fim do arquivo:

```tsx
describe("DocumentsSection — visualizar e baixar", () => {
  const blob = new Blob(["%PDF"], { type: "application/pdf" });
  let criarUrl: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    logado();
    anexosEmitem(LISTA);
    mToken.tokenValido.mockReturnValue(true);
    mDrive.baixarArquivo.mockResolvedValue(blob);
    criarUrl = vi.fn(() => "blob:local/1");
    Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("visualizar abre a aba antes de buscar e depois aponta para o blob", async () => {
    const aba = { location: { href: "" }, close: vi.fn() };
    const abrir = vi.spyOn(window, "open").mockReturnValue(aba as unknown as Window);
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    expect(abrir).toHaveBeenCalledWith("", "_blank");
    expect(abrir.mock.invocationCallOrder[0]).toBeLessThan(mDrive.baixarArquivo.mock.invocationCallOrder[0]);
    expect(mDrive.baixarArquivo).toHaveBeenCalledWith("d2");
    await waitFor(() => expect(aba.location.href).toBe("blob:local/1"));
    expect(criarUrl).toHaveBeenCalledWith(blob);
  });

  it("visualizar com token vencido só renova o acesso e pede novo toque", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockResolvedValue("t");
    const abrir = vi.spyOn(window, "open");
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    expect(await screen.findByText("Acesso ao Drive liberado. Toque em Visualizar de novo.")).toBeInTheDocument();
    expect(abrir).not.toHaveBeenCalled();
    expect(mDrive.baixarArquivo).not.toHaveBeenCalled();
  });

  it("falha ao visualizar fecha a aba e mostra alerta", async () => {
    const aba = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(aba as unknown as Window);
    mDrive.baixarArquivo.mockRejectedValue(new Error("404"));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Visualizar [Hotel]Praga.pdf" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível abrir o documento.");
    expect(aba.close).toHaveBeenCalled();
  });

  it("baixar cria um link com o nome do arquivo e clica nele", async () => {
    const cliques: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      cliques.push(this);
    });
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar [Trem]Berlim-Praga.pdf" }));

    await waitFor(() => expect(cliques).toHaveLength(1));
    expect(mDrive.baixarArquivo).toHaveBeenCalledWith("d1");
    expect(cliques[0].download).toBe("[Trem]Berlim-Praga.pdf");
    expect(cliques[0].href).toBe("blob:local/1");
    expect(cliques[0].isConnected).toBe(false);
  });

  it("falha ao baixar mostra alerta", async () => {
    mDrive.baixarArquivo.mockRejectedValue(new Error("500"));
    render(<DocumentsSection slug="praga" />);
    fireEvent.click(screen.getByRole("button", { name: "Baixar [Trem]Berlim-Praga.pdf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível baixar o documento.");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/destination/DocumentsSection.test.tsx`
Expected: FAIL — `window.open` não chamado / nenhum `alert`.

- [ ] **Step 3: Implement** — substituir `src/components/destination/DocumentList.tsx` inteiro

```tsx
import { useState } from "react";
import type { Anexo } from "../../data/anexos";
import { baixarArquivo } from "../../data/drive";
import { obterToken, tokenValido } from "../../data/googleToken";
import { Glyph, anexoGlyph } from "./glyphs";
import styles from "./DocumentsSection.module.css";

const VIDA_URL_MS = 60_000;

function liberarDepois(url: string) {
  setTimeout(() => URL.revokeObjectURL(url), VIDA_URL_MS);
}

export function DocumentList({ anexos }: { anexos: Anexo[] }) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (anexos.length === 0) return <p className={styles.vazio}>Nenhum documento anexado.</p>;

  async function visualizar(anexo: Anexo) {
    setErro(null);
    setAviso(null);
    // O GIS também abre uma janela; o navegador libera só uma por toque.
    if (!tokenValido()) {
      try {
        await obterToken();
        setAviso("Acesso ao Drive liberado. Toque em Visualizar de novo.");
      } catch {
        setErro("Não foi possível acessar o Drive.");
      }
      return;
    }
    // Abre a aba ainda dentro do toque: o Safari do iPhone bloqueia janelas abertas depois de um await.
    const aba = window.open("", "_blank");
    setOcupado(`${anexo.id}:ver`);
    try {
      const url = URL.createObjectURL(await baixarArquivo(anexo.driveId));
      if (aba) aba.location.href = url;
      else window.open(url, "_blank");
      liberarDepois(url);
    } catch {
      aba?.close();
      setErro("Não foi possível abrir o documento.");
    } finally {
      setOcupado(null);
    }
  }

  async function baixar(anexo: Anexo) {
    setErro(null);
    setAviso(null);
    setOcupado(`${anexo.id}:baixar`);
    try {
      const url = URL.createObjectURL(await baixarArquivo(anexo.driveId));
      const link = document.createElement("a");
      link.href = url;
      link.download = anexo.nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
      liberarDepois(url);
    } catch {
      setErro("Não foi possível baixar o documento.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      <ul className={styles.lista}>
        {anexos.map((anexo) => (
          <li key={anexo.id} className={styles.item}>
            <span className={styles.chip}>
              <Glyph name={anexoGlyph(anexo.tipo)} />
            </span>
            <span className={styles.nome}>{anexo.nome}</span>
            <span className={styles.tipo}>{anexo.tipo}</span>
            <span className={styles.acoes}>
              <button
                type="button"
                className={styles.acao}
                aria-label={`Visualizar ${anexo.nome}`}
                aria-busy={ocupado === `${anexo.id}:ver`}
                disabled={ocupado !== null}
                onClick={() => void visualizar(anexo)}
              >
                <Glyph name="eye" />
              </button>
              <button
                type="button"
                className={styles.acao}
                aria-label={`Baixar ${anexo.nome}`}
                aria-busy={ocupado === `${anexo.id}:baixar`}
                disabled={ocupado !== null}
                onClick={() => void baixar(anexo)}
              >
                <Glyph name="download" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {aviso && (
        <p className={styles.aviso} role="status">
          {aviso}
        </p>
      )}
      {erro && (
        <p className={styles.erro} role="alert">
          {erro}
        </p>
      )}
    </>
  );
}
```

- [ ] **Step 4: Run tests**

Run: `npm run test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/destination/DocumentList.tsx src/components/destination/DocumentsSection.test.tsx
git commit -m "Visualiza e baixa os documentos anexados

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Página do destino, regras, documentação e verificação final

**Files:**
- Modify: `src/pages/DestinationPage.tsx`
- Modify: `src/pages/DestinationPage.test.tsx` (um teste novo)
- Modify: `firestore.rules`
- Modify: `README.md` (seção nova "Documentos (Google Drive)", depois de "Viagem no Firestore")
- Modify: `.interface-design/system.md`

**Interfaces:**
- Consumes: `DocumentsSection` (T6).

- [ ] **Step 1: Write the failing test** — em `src/pages/DestinationPage.test.tsx`, dentro do `describe("DestinationPage", …)`, usando os helpers `stubFetch`, `renderApp` e `twoStayTrip` que o arquivo já tem:

```tsx
  it("termina com a seção Documentos (sem configuração nos testes)", async () => {
    stubFetch(twoStayTrip);
    window.location.hash = "#/destino/viena-1";
    renderApp();

    const titulo = await screen.findByRole("heading", { name: "Documentos" });
    expect(titulo.closest("section")).toHaveTextContent("Documentos não configurados");
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/pages/DestinationPage.test.tsx`
Expected: FAIL — heading "Documentos" não encontrado.

- [ ] **Step 3: Implement**

`src/pages/DestinationPage.tsx`: acrescentar `import { DocumentsSection } from "../components/destination/DocumentsSection";` e, entre `<ItineraryByDay stay={stay} />` e `<WarningNotice warnings={stay.warnings} />`:

```tsx
      <DocumentsSection slug={stay.slug} />
```

`firestore.rules`: antes de `match /{document=**}`, acrescentar:

```
    function autorizado() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email.lower() in
           get(/databases/$(database)/documents/config/autorizados).data.emails;
    }

    match /destinos/{destino}/anexos/{anexo} {
      allow read: if autorizado();
      allow create: if autorizado()
        && request.resource.data.keys().hasOnly(['nome', 'tipo', 'driveId', 'enviadoEm'])
        && request.resource.data.keys().hasAll(['nome', 'tipo', 'driveId', 'enviadoEm'])
        && request.resource.data.tipo in ['Passagem', 'Hospedagem', 'Ingressos', 'Outros']
        && request.resource.data.nome is string
        && request.resource.data.nome.size() >= 1
        && request.resource.data.nome.size() <= 200
        && request.resource.data.driveId is string
        && request.resource.data.driveId.size() >= 1
        && request.resource.data.driveId.size() <= 200
        && request.resource.data.enviadoEm == request.time;
      allow update, delete: if false;
    }
```

(O `function autorizado()` fica dentro de `match /databases/{database}/documents { … }`, no mesmo nível dos outros `match`.)

`README.md`: nova seção depois de "Viagem no Firestore":

```markdown
## Documentos (Google Drive)

Cada destino tem a seção Documentos. Os arquivos vão para a pasta compartilhada do Drive,
e o registro (nome, tipo, ID no Drive) fica em `destinos/{slug}/anexos`. Só e-mails
listados em `config/autorizados` veem e anexam.

Configuração (uma vez):

1. Firebase Console → Authentication: ative o provedor **Google** e inclua o domínio do
   Netlify em "Domínios autorizados".
2. Google Cloud Console (mesmo projeto): ative a **Google Drive API**.
3. Tela de consentimento OAuth em modo **Teste**, com os escopos `drive.file` e
   `drive.readonly`, e cada e-mail autorizado como usuário de teste.
4. Credenciais → OAuth Client ID "Aplicativo da Web", com origens
   `http://localhost:5173` e a URL do Netlify.
5. Defina no `.env.local` e no Netlify:
   `VITE_GOOGLE_CLIENT_ID=<client id>` e
   `VITE_DRIVE_PASTA_ID=1GvbsLXebT1FMxHNgb1GuRTwllSEMttmT`.
6. Firestore: crie `config/autorizados` com o campo `emails` (array de strings em
   minúsculas).
7. Publique de novo as regras: cole o `firestore.rules` atualizado em Firestore → Regras.
8. Dê permissão de **edição** na pasta do Drive a cada e-mail autorizado.

Para tirar um anexo, apague o documento em `destinos/{slug}/anexos` e o arquivo no Drive.
```

`.interface-design/system.md`, em "Component patterns", depois do item "Calendar reminder bell":

```markdown
- **Documents section** (`DocumentsSection.module.css`): last card of the destination
  page. Locked / no-access state = centered inset panel with dashed border-1, an **unlit
  station** (0.9rem, 2px dashed `--border-3`), quiet text and the lit "Entrar com Google"
  pill. Signed in: data rows in a grid `glyph | name | type | actions` (under 30rem the
  name moves to its own line). Type glyph in a neutral 1.5rem round chip
  (`anexoGlyph`: Passagem→route, Hospedagem→bed, Ingressos→ticket, Outros→doc). Type is
  a neutral mono pill — **never lit**, lit means "comprado". Visualizar/Baixar are 44px
  icon buttons (`eye`, `download`), unlit until hover/focus (bell look); busy =
  `aria-busy` + pulsing glyph (off under reduced motion). Upload form follows Forms
  (Tipo select + file input + lit "Anexar"). Footer: signed-in e-mail in mono
  `--text-3` + quiet "Sair".
```

E no item "Kind glyphs", acrescentar `bed, doc, eye, download` à lista de glifos.

- [ ] **Step 4: Run the full verification**

Run: `npm run test`
Expected: PASS (todos).

Run: `npm run build`
Expected: build sem erros de TypeScript.

- [ ] **Step 5: Commit**

```bash
git add src/pages/DestinationPage.tsx src/pages/DestinationPage.test.tsx firestore.rules README.md .interface-design/system.md
git commit -m "Liga a seção Documentos à página do destino e protege os anexos nas regras

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 6: Checklist manual (para o usuário, depois do deploy das regras)**

Rules Playground do Console:
1. `get /destinos/praga/anexos/x` sem login → negado.
2. Com e-mail fora da lista → negado; com e-mail da lista → permitido.
3. `create` com os 4 campos válidos e `enviadoEm = request.time` → permitido.
4. `create` com tipo "Foto", com campo extra ou sem `driveId` → negado.
5. `update` e `delete` → negados.
6. `get /config/autorizados` → negado; `get /destinos/praga` sem login → permitido.

Ponta a ponta, no desktop e no iPhone: entrar, anexar um PDF, visualizar, baixar e sair.
