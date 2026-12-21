# Viagem no Firestore — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O site lê a viagem do Firestore em tempo real, com o `public/viagem.json` como reserva e backup, e ganha scripts para importar o arquivo para o banco e exportar o banco para o arquivo.

**Architecture:** As funções puras de conversão entre o JSON e os documentos (`viagemDocs.ts`) ficam separadas do listener do Firestore (`viagemRemota.ts`). Assim, os scripts em Node usam a conversão sem importar o SDK web. O `TripProvider` assina o banco por `import()` dinâmico e passa cada retorno pela mesma validação de hoje (`interpretarViagem`, extraída de `loadTrip`). Os scripts usam o `firebase-admin` com uma chave de conta de serviço local.

**Tech Stack:** React 18, TypeScript, Vite 5, Firestore web SDK (`firebase` 13), `firebase-admin` e `tsx` (só desenvolvimento), Node 24.

**Spec:** `docs/superpowers/specs/2026-12-21-viagem-firestore-design.md`

## Global Constraints

- Nenhum teste automatizado novo nesta entrega. Os testes existentes (`npx vitest run`, hoje 196) e o `npx tsc -b` precisam continuar passando.
- Depois de rodar `tsc -b`, reverta `tsconfig.app.tsbuildinfo` (`git checkout -- tsconfig.app.tsbuildinfo`) e nunca o commite.
- O Financeiro não muda.
- O pacote principal não pode importar `firebase/*` estaticamente. O Firestore entra só por `import()` dinâmico.
- Com as variáveis `VITE_FIREBASE_*` vazias (testes e e2e), o site segue exatamente o fluxo atual do `loadTrip()`, sem aviso.
- Avisos, com o texto exato: `Exibindo cópia local da viagem.` e `Sem conexão com o banco; dados podem estar desatualizados.`
- Coleções e documentos: `viagem/info` e `destinos/{id}`. Cada destino tem o campo numérico `ordem`.
- Chave de serviço: a variável `FIREBASE_SERVICE_ACCOUNT`, ou o padrão `firebase-admin.local.json`, explicitamente no `.gitignore`.
- Comandos npm: `viagem:importar` (aceita `-- --forcar`) e `viagem:backup`.
- Mensagens de commit em português e terminadas com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisões do plano (além da spec)

- A spec põe `montarViagem` e `separarViagem` em `viagemRemota.ts`. O plano as move para `src/data/viagemDocs.ts`, sem nenhum import do Firebase, para que os scripts em Node possam usá-las. O `ouvirViagem` fica em `viagemRemota.ts`.
- `ouvirViagem` lê a coleção `destinos` sem `orderBy("ordem")` e ordena no cliente. Um `orderBy` do Firestore esconderia um destino criado no Console sem o campo `ordem`.
- O Firestore devolve as chaves dos mapas em ordem alfabética. Por isso o `montarViagem` reordena as chaves na ordem do `viagem.json` atual, para o backup não gerar um diff gigante.
- `lerConfig` passa para `src/data/firebaseConfig.ts`, que não importa nada do Firebase, para o `TripProvider` saber se o Firebase está configurado sem pesar no pacote. O `firebase.ts` reexporta `lerConfig`, então os testes existentes não mudam.

---

### Task 1: Corrigir coordenadas, extrair `interpretarViagem` e separar a config do Firebase

**Files:**
- Modify: `public/viagem.json` (coordenadas de Praga, Viena, Budapeste e Cracovia)
- Modify: `src/data/trip.ts:295-353` (`loadTrip`)
- Create: `src/data/firebaseConfig.ts`
- Modify: `src/data/firebase.ts`

**Interfaces:**
- Produces: `interpretarViagem(bruto: unknown): LoadResult` (em `trip.ts`), `firebaseConfigurado(): boolean` e `lerConfig(env)` (em `firebaseConfig.ts`).

- [ ] **Step 1: Corrigir as coordenadas em `public/viagem.json`**

Troque só os blocos `"coordenadas"` destas paradas:

| Parada (`name`) | Novo valor |
|---|---|
| `Praga` | `{ "lat": 50.0755, "lon": 14.4378 }` |
| `Viena` | `{ "lat": 48.2082, "lon": 16.3738 }` |
| `Budapeste` | `{ "lat": 47.4979, "lon": 19.0402 }` |
| `Cracovia` | `{ "lat": 50.0647, "lon": 19.945 }` |

Não mexa em nenhum outro campo nem na formatação do arquivo.

- [ ] **Step 2: Extrair `interpretarViagem` em `src/data/trip.ts`**

Troque o trecho de `loadTrip`, de `const text = await response.text();` até o `return normalize(result.data);` no fim da função, por:

```ts
  const text = await response.text();

  let parsed: unknown;
  try {
    parsed = text.trim().length === 0 ? {} : JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: { kind: "invalid-json", message: "Não foi possível ler os dados (JSON inválido)." },
    };
  }

  return interpretarViagem(parsed);
}

/**
 * Valida e normaliza a viagem já parseada, venha ela do `viagem.json` ou do Firestore.
 */
export function interpretarViagem(parsed: unknown): LoadResult {
  if (parsed === null || (Array.isArray(parsed) && parsed.length === 0)) {
    return { ok: true, trip: emptyTrip(), warnings: [] };
  }
  if (Array.isArray(parsed)) {
    return {
      ok: false,
      error: { kind: "invalid-data", message: "Formato de dados inesperado." },
    };
  }

  const result = RawTripSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      error: { kind: "invalid-data", message: "Não foi possível ler os dados (formato inesperado)." },
    };
  }

  return normalize(result.data);
}
```

Mantenha as mensagens e os ramos exatamente como estão hoje; só muda onde ficam.

- [ ] **Step 3: Criar `src/data/firebaseConfig.ts`**

```ts
import type { FirebaseOptions } from "firebase/app";

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor.trim() : null;
}

export function lerConfig(env: Record<string, unknown>): FirebaseOptions | null {
  const apiKey = texto(env.VITE_FIREBASE_API_KEY);
  const authDomain = texto(env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = texto(env.VITE_FIREBASE_PROJECT_ID);
  const appId = texto(env.VITE_FIREBASE_APP_ID);
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

export const firebaseConfig = lerConfig(import.meta.env);

export function firebaseConfigurado(): boolean {
  return firebaseConfig !== null;
}
```

O `import type` some na compilação, então este arquivo não carrega o SDK.

- [ ] **Step 4: Ajustar `src/data/firebase.ts`**

Substitua o conteúdo por:

```ts
import { initializeApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig";

export { lerConfig } from "./firebaseConfig";

export const db: Firestore | null = firebaseConfig
  ? getFirestore(initializeApp(firebaseConfig))
  : null;
```

- [ ] **Step 5: Verificar**

Run: `npx vitest run` (esperado: tudo passando, mesma contagem de antes), depois `npx tsc -b` (esperado: sem erros) e `git checkout -- tsconfig.app.tsbuildinfo`.

- [ ] **Step 6: Commit**

```bash
git add public/viagem.json src/data/trip.ts src/data/firebaseConfig.ts src/data/firebase.ts
git commit -m "Corrige coordenadas e separa interpretação da viagem e config do Firebase

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Conversão JSON ⇄ documentos, listener do Firestore e regras

**Files:**
- Create: `src/data/viagemDocs.ts`
- Create: `src/data/viagemRemota.ts`
- Modify: `firestore.rules`

**Interfaces:**
- Consumes: `normalizeSlug(name: string): string` de `src/data/slug.ts`; `db: Firestore | null` de `src/data/firebase.ts`.
- Produces:
  - `viagemDocs.ts`: tipos `ViagemJson`, `InfoDoc`, `DestinoDoc`; `separarViagem(json: ViagemJson): { info: InfoDoc; destinos: { id: string; dados: DestinoDoc }[] }`; `montarViagem(info: InfoDoc | undefined, destinos: DestinoDoc[]): ViagemJson`.
  - `viagemRemota.ts`: `ouvirViagem(onDados: (bruto: ViagemJson | null) => void, onErro: (erro: Error) => void): () => void`.

- [ ] **Step 1: Criar `src/data/viagemDocs.ts`**

```ts
import { normalizeSlug } from "./slug";

type Objeto = Record<string, unknown>;

export interface ViagemJson {
  title?: unknown;
  origin?: unknown;
  generalItems?: unknown;
  destinos?: Objeto[];
}

export interface InfoDoc {
  title?: unknown;
  origin?: unknown;
  generalItems?: unknown;
}

export type DestinoDoc = Objeto & { ordem?: unknown };

// Ordem das chaves no viagem.json atual. Chaves fora da lista vão para o fim, em ordem alfabética.
const ORDEM_TOPO = ["title", "origin", "generalItems", "destinos"];
const ORDEM_ITEM_GERAL = ["kind", "title", "status", "value", "currency"];
const ORDEM_DESTINO = [
  "name", "label", "slug", "inicioData", "fimData", "coordenadas",
  "hospedagens", "translados", "roteiro",
];
const ORDEM_COORDENADAS = ["lat", "lon"];
const ORDEM_HOSPEDAGEM = [
  "nome", "endereco", "checkin", "checkout", "status", "valor", "moeda", "mapa",
];
const ORDEM_TRANSLADO = ["modo", "partida", "chegada", "horario", "valor", "moeda", "status"];
const ORDEM_ROTEIRO = ["data", "horario", "titulo", "tipo", "status", "valor", "moeda", "mapa"];

function ehObjeto(valor: unknown): valor is Objeto {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function ordenarChaves(obj: Objeto, ordem: string[]): Objeto {
  const saida: Objeto = {};
  for (const chave of ordem) {
    if (chave in obj && obj[chave] !== undefined) saida[chave] = obj[chave];
  }
  for (const chave of Object.keys(obj).filter((c) => !ordem.includes(c)).sort()) {
    if (obj[chave] !== undefined) saida[chave] = obj[chave];
  }
  return saida;
}

function ordenarLista(valor: unknown, ordem: string[]): unknown {
  if (!Array.isArray(valor)) return valor;
  return valor.map((item) => (ehObjeto(item) ? ordenarChaves(item, ordem) : item));
}

function formatarDestino(dados: DestinoDoc): Objeto {
  const { ordem: _ordem, ...resto } = dados;
  const destino: Objeto = { ...resto };
  if (ehObjeto(destino.coordenadas)) {
    destino.coordenadas = ordenarChaves(destino.coordenadas, ORDEM_COORDENADAS);
  }
  destino.hospedagens = ordenarLista(destino.hospedagens, ORDEM_HOSPEDAGEM);
  destino.translados = ordenarLista(destino.translados, ORDEM_TRANSLADO);
  destino.roteiro = ordenarLista(destino.roteiro, ORDEM_ROTEIRO);
  return ordenarChaves(destino, ORDEM_DESTINO);
}

function numeroDaOrdem(dados: DestinoDoc): number {
  return typeof dados.ordem === "number" && Number.isFinite(dados.ordem)
    ? dados.ordem
    : Number.POSITIVE_INFINITY;
}

/** Junta os documentos do Firestore no formato do viagem.json. Destinos sem `ordem` vão para o fim. */
export function montarViagem(info: InfoDoc | undefined, destinos: DestinoDoc[]): ViagemJson {
  const ordenados = destinos
    .map((dados, indice) => ({ dados, indice }))
    .sort((a, b) => numeroDaOrdem(a.dados) - numeroDaOrdem(b.dados) || a.indice - b.indice)
    .map(({ dados }) => formatarDestino(dados));

  const topo: Objeto = {
    title: info?.title,
    origin: info?.origin,
    generalItems: ordenarLista(info?.generalItems, ORDEM_ITEM_GERAL),
    destinos: ordenados,
  };
  return ordenarChaves(topo, ORDEM_TOPO) as ViagemJson;
}

function idBase(destino: Objeto, indice: number): string {
  const slug = typeof destino.slug === "string" ? normalizeSlug(destino.slug) : "";
  if (slug) return slug;
  const nome = typeof destino.name === "string" ? normalizeSlug(destino.name) : "";
  return nome || `destino-${indice + 1}`;
}

/** Divide o viagem.json em `viagem/info` e um documento por destino, com id legível e `ordem`. */
export function separarViagem(json: ViagemJson): {
  info: InfoDoc;
  destinos: { id: string; dados: DestinoDoc }[];
} {
  const lista = Array.isArray(json.destinos) ? json.destinos.filter(ehObjeto) : [];
  const bases = lista.map((destino, indice) => idBase(destino, indice));
  const total = new Map<string, number>();
  for (const base of bases) total.set(base, (total.get(base) ?? 0) + 1);
  const vistos = new Map<string, number>();

  const destinos = lista.map((destino, indice) => {
    const base = bases[indice];
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    const id = (total.get(base) ?? 0) > 1 ? `${base}-${n}` : base;
    return { id, dados: { ...destino, ordem: indice + 1 } };
  });

  const info: InfoDoc = {
    title: json.title ?? "",
    origin: json.origin ?? "",
    generalItems: Array.isArray(json.generalItems) ? json.generalItems : [],
  };
  return { info, destinos };
}
```

Com o `viagem.json` atual, os ids saem `berlin-1`, `praga`, `viena`, `budapeste`, `cracovia` e `berlin-2`.

- [ ] **Step 2: Criar `src/data/viagemRemota.ts`**

```ts
import { collection, doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { montarViagem, type DestinoDoc, type InfoDoc, type ViagemJson } from "./viagemDocs";

/**
 * Assina `viagem/info` e a coleção `destinos` em tempo real. Chama `onDados` quando os dois
 * já responderam, e de novo a cada mudança. `null` significa banco vazio (sem info e sem destinos).
 */
export function ouvirViagem(
  onDados: (bruto: ViagemJson | null) => void,
  onErro: (erro: Error) => void,
): () => void {
  if (!db) {
    onErro(new Error("Firebase não configurado."));
    return () => {};
  }

  let info: InfoDoc | undefined;
  let infoRecebido = false;
  let destinos: DestinoDoc[] | undefined;
  let falhou = false;

  const emitir = () => {
    if (falhou || !infoRecebido || destinos === undefined) return;
    if (info === undefined && destinos.length === 0) onDados(null);
    else onDados(montarViagem(info, destinos));
  };

  const falhar = (erro: Error) => {
    if (falhou) return;
    falhou = true;
    onErro(erro);
  };

  const pararInfo = onSnapshot(
    doc(db, "viagem", "info"),
    (snap) => {
      info = snap.exists() ? (snap.data() as InfoDoc) : undefined;
      infoRecebido = true;
      emitir();
    },
    falhar,
  );

  const pararDestinos = onSnapshot(
    collection(db, "destinos"),
    (snap) => {
      destinos = snap.docs.map((d) => d.data() as DestinoDoc);
      emitir();
    },
    falhar,
  );

  return () => {
    pararInfo();
    pararDestinos();
  };
}
```

- [ ] **Step 3: Liberar leitura em `firestore.rules`**

Logo antes de `match /{document=**} {`, insira:

```
    match /viagem/{doc} {
      allow read: if true;
      allow write: if false;
    }

    match /destinos/{doc} {
      allow read: if true;
      allow write: if false;
    }

```

- [ ] **Step 4: Verificar**

Run: `npx vitest run` (esperado: tudo passando) e `npx tsc -b` (esperado: sem erros), depois `git checkout -- tsconfig.app.tsbuildinfo`.

- [ ] **Step 5: Commit**

```bash
git add src/data/viagemDocs.ts src/data/viagemRemota.ts firestore.rules
git commit -m "Adiciona conversão da viagem para documentos e leitura em tempo real do Firestore

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `TripProvider` assina o banco, com reserva no arquivo

**Files:**
- Modify: `src/app/TripProvider.tsx`
- Modify: `src/app/TripProvider.module.css`

**Interfaces:**
- Consumes: `loadTrip()` e `interpretarViagem(bruto)` de `src/data/trip.ts`; `firebaseConfigurado()` de `src/data/firebaseConfig.ts`; `ouvirViagem` de `src/data/viagemRemota.ts`, só por `import()` dinâmico.
- Produces: `useTrip(): LoadResult`, sem mudança.

- [ ] **Step 1: Substituir `src/app/TripProvider.tsx`**

```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { interpretarViagem, loadTrip, type LoadResult } from "../data/trip";
import { firebaseConfigurado } from "../data/firebaseConfig";
import { EmptyState } from "../components/EmptyState";
import styles from "./TripProvider.module.css";

const TripContext = createContext<LoadResult | null>(null);

const AVISO_COPIA_LOCAL = "Exibindo cópia local da viagem.";
const AVISO_DESATUALIZADO = "Sem conexão com o banco; dados podem estar desatualizados.";

export function useTrip(): LoadResult {
  const result = useContext(TripContext);
  if (result === null) {
    throw new Error("useTrip must be used within TripProvider");
  }
  return result;
}

type ProviderState =
  | { phase: "loading" }
  | { phase: "loaded"; result: LoadResult; aviso?: string };

function isEmptyTrip(result: LoadResult): boolean {
  return result.ok && result.trip.stays.length === 0 && result.trip.generalItems.length === 0;
}

export function TripProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProviderState>({ phase: "loading" });

  useEffect(() => {
    let cancelado = false;
    let recebeuDados = false;
    let pararAssinatura: (() => void) | undefined;

    const usarArquivo = (aviso?: string) => {
      loadTrip().then((result) => {
        if (!cancelado) setState({ phase: "loaded", result, aviso });
      });
    };

    if (!firebaseConfigurado()) {
      usarArquivo();
      return () => {
        cancelado = true;
      };
    }

    import("../data/viagemRemota")
      .then(({ ouvirViagem }) => {
        if (cancelado) return;
        pararAssinatura = ouvirViagem(
          (bruto) => {
            if (cancelado) return;
            if (bruto === null && !recebeuDados) {
              usarArquivo(AVISO_COPIA_LOCAL);
              return;
            }
            recebeuDados = true;
            setState({ phase: "loaded", result: interpretarViagem(bruto ?? {}) });
          },
          () => {
            if (cancelado) return;
            if (recebeuDados) {
              setState((atual) =>
                atual.phase === "loaded" ? { ...atual, aviso: AVISO_DESATUALIZADO } : atual,
              );
            } else {
              usarArquivo(AVISO_COPIA_LOCAL);
            }
          },
        );
      })
      .catch(() => {
        if (!cancelado) usarArquivo(AVISO_COPIA_LOCAL);
      });

    return () => {
      cancelado = true;
      pararAssinatura?.();
    };
  }, []);

  if (state.phase === "loading") {
    return (
      <div className={styles.status} role="status">
        Carregando dados da viagem…
      </div>
    );
  }

  const { result, aviso } = state;
  const faixa = aviso ? (
    <div className={styles.aviso} role="status">
      {aviso}
    </div>
  ) : null;

  if (!result.ok) {
    return (
      <>
        {faixa}
        <div className={styles.status} role="alert">
          {result.error.message}
        </div>
      </>
    );
  }

  if (isEmptyTrip(result)) {
    return (
      <>
        {faixa}
        <EmptyState message="Nenhum destino cadastrado." />
      </>
    );
  }

  return (
    <TripContext.Provider value={result}>
      {faixa}
      {children}
    </TripContext.Provider>
  );
}
```

- [ ] **Step 2: Acrescentar o estilo da faixa em `src/app/TripProvider.module.css`**

```css
.aviso {
  max-width: 64rem;
  margin: var(--sp-3) auto 0;
  padding: var(--sp-2) var(--sp-4);
  color: var(--text-2);
  font-family: var(--font-mono);
  font-size: 0.8rem;
  text-align: center;
  background: var(--surface-1);
  border: 1px solid var(--border-1);
  border-radius: var(--r-2);
}
```

- [ ] **Step 3: Verificar**

Run: `npx vitest run` (esperado: tudo passando; o `TripProvider.test.tsx` segue no caminho sem Firebase), `npx tsc -b` (sem erros) e `git checkout -- tsconfig.app.tsbuildinfo`.

Depois `npm run build` e confira na saída que o maior chunk `index-*.js` continua em torno de 270 kB, e que o Firestore segue num chunk separado.

- [ ] **Step 4: Commit**

```bash
git add src/app/TripProvider.tsx src/app/TripProvider.module.css
git commit -m "Lê a viagem do Firestore em tempo real com reserva no viagem.json

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Scripts de importação e backup, `.gitignore`, README e ADR

**Files:**
- Create: `scripts/firebaseAdmin.ts`
- Create: `scripts/viagem-importar.ts`
- Create: `scripts/viagem-backup.ts`
- Modify: `package.json` (scripts e devDependencies)
- Modify: `.gitignore`
- Modify: `README.md` (nova seção após "## Financeiro (Firebase)")
- Modify: `.compozy/tasks/eurotrip-app/adrs/adr-007.md`

**Interfaces:**
- Consumes: `separarViagem` e `montarViagem` de `src/data/viagemDocs.ts`. Importe pelo caminho relativo com extensão `.ts`, por exemplo `../src/data/viagemDocs.ts`, que o `tsx` resolve. O `viagemDocs.ts` importa `./slug`, que também é puro.

- [ ] **Step 1: Instalar as dependências de desenvolvimento**

Run: `npm install -D firebase-admin tsx`

- [ ] **Step 2: Adicionar os scripts em `package.json`**

Em `"scripts"`, depois de `"test:e2e"`:

```json
    "viagem:importar": "tsx scripts/viagem-importar.ts",
    "viagem:backup": "tsx scripts/viagem-backup.ts"
```

- [ ] **Step 3: Criar `scripts/firebaseAdmin.ts`**

```ts
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export function abrirBanco(): Firestore {
  const caminho = process.env.FIREBASE_SERVICE_ACCOUNT ?? "firebase-admin.local.json";
  let conta: Record<string, string>;
  try {
    conta = JSON.parse(readFileSync(caminho, "utf8"));
  } catch {
    console.error(
      `Chave de conta de serviço não encontrada em "${caminho}". Veja "Viagem no Firestore" no README.`,
    );
    process.exit(1);
  }
  const app = initializeApp({ credential: cert(conta) });
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}
```

- [ ] **Step 4: Criar `scripts/viagem-importar.ts`**

```ts
import { readFileSync } from "node:fs";
import { separarViagem, type ViagemJson } from "../src/data/viagemDocs.ts";
import { abrirBanco } from "./firebaseAdmin.ts";

const ARQUIVO = "public/viagem.json";
const forcar = process.argv.includes("--forcar");

const json = JSON.parse(readFileSync(ARQUIVO, "utf8")) as ViagemJson;
const { info, destinos } = separarViagem(json);

const db = abrirBanco();
const [infoAtual, existentes] = await Promise.all([
  db.doc("viagem/info").get(),
  db.collection("destinos").get(),
]);

if ((infoAtual.exists || !existentes.empty) && !forcar) {
  console.error(
    "O banco já tem dados da viagem. Para sobrescrever, rode: npm run viagem:importar -- --forcar",
  );
  process.exit(1);
}

const ids = new Set(destinos.map((d) => d.id));
const lote = db.batch();
lote.set(db.doc("viagem/info"), info);
for (const { id, dados } of destinos) {
  lote.set(db.collection("destinos").doc(id), dados);
}
for (const docAtual of existentes.docs) {
  if (!ids.has(docAtual.id)) lote.delete(docAtual.ref);
}
await lote.commit();

console.log(`Importado: viagem/info e ${destinos.length} destinos (${[...ids].join(", ")}).`);
```

- [ ] **Step 5: Criar `scripts/viagem-backup.ts`**

```ts
import { writeFileSync } from "node:fs";
import { montarViagem, type DestinoDoc, type InfoDoc } from "../src/data/viagemDocs.ts";
import { abrirBanco } from "./firebaseAdmin.ts";

const ARQUIVO = "public/viagem.json";

const db = abrirBanco();
const [info, destinos] = await Promise.all([
  db.doc("viagem/info").get(),
  db.collection("destinos").get(),
]);

if (!info.exists && destinos.empty) {
  console.error("O banco está vazio; nada a exportar. Rode antes: npm run viagem:importar");
  process.exit(1);
}

const json = montarViagem(
  info.exists ? (info.data() as InfoDoc) : undefined,
  destinos.docs.map((d) => d.data() as DestinoDoc),
);
writeFileSync(ARQUIVO, JSON.stringify(json, null, 2) + "\n", "utf8");

console.log(`Backup gravado em ${ARQUIVO} (${destinos.size} destinos). Confira com git diff.`);
```

- [ ] **Step 6: Ignorar a chave em `.gitignore`**

Acrescente, depois da linha `.env`:

```
firebase-admin.local.json
```

- [ ] **Step 7: Nova seção no `README.md`**

Insira, logo antes de `## Publicando (deploy)`:

````markdown
## Viagem no Firestore

Com o Firebase configurado (seção anterior), o site lê a viagem do Firestore em tempo
real: `viagem/info` (título, origem e itens gerais) e a coleção `destinos`, com um
documento por parada. O `public/viagem.json` vira backup e reserva. O site o usa quando
o Firebase não está configurado, e também quando o banco falha ou está vazio; nesse caso
aparece o aviso "Exibindo cópia local da viagem."

1. Publique de novo as regras: cole o `firestore.rules` atualizado em Firestore → Regras.
2. Gere a chave de administrador: Console → Configurações do projeto → Contas de
   serviço → Gerar nova chave privada. Salve o arquivo na raiz do repositório como
   `firebase-admin.local.json`, que o git ignora. Para usar outro caminho, defina
   `FIREBASE_SERVICE_ACCOUNT`. Nunca commite esse arquivo.
3. Faça a carga inicial, uma vez só:

   ```bash
   npm run viagem:importar
   ```

   O script recusa se o banco já tiver dados. Para sobrescrever tudo com o arquivo, use
   `npm run viagem:importar -- --forcar`.
4. Edite a viagem no Console, em Firestore → Dados. Cada destino tem o campo `ordem`
   (1, 2, 3…). Ao criar uma parada nova, preencha-o; o site ordena pela data de início, e
   `ordem` só desempata.
5. Para atualizar o backup no repositório:

   ```bash
   npm run viagem:backup
   git diff public/viagem.json
   ```
````

- [ ] **Step 8: Complementar o ADR-007**

Em `.compozy/tasks/eurotrip-app/adrs/adr-007.md`, antes de `## References`, insira:

```markdown
## Addendum (2026-12-21): viagem no Firestore

A viagem também passou para o Firestore (`viagem/info` e `destinos/*`), com leitura
pública e escrita negada pelas regras. A edição é feita no Console. O `public/viagem.json`
virou backup, gerado por `npm run viagem:backup`, e é a reserva quando o banco falha ou
não está configurado. Os scripts usam `firebase-admin` com uma chave de conta de serviço
local, fora do git.

Consequência: a fonte da viagem sai do git. O histórico só existe nos backups commitados.
```

Na lista de `## References`, acrescente `docs/superpowers/specs/2026-12-21-viagem-firestore-design.md`.

- [ ] **Step 9: Verificar**

Run: `npx vitest run` (tudo passando), `npx tsc -b` (sem erros), `git checkout -- tsconfig.app.tsbuildinfo`.

Depois rode `npm run viagem:backup` sem a chave e confira que o processo termina com a mensagem "Chave de conta de serviço não encontrada…" e código diferente de zero.

- [ ] **Step 10: Commit**

```bash
git add scripts package.json package-lock.json .gitignore README.md .compozy/tasks/eurotrip-app/adrs/adr-007.md
git commit -m "Adiciona scripts de importação e backup da viagem no Firestore

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Verificação manual (depois do plano, pelo usuário)

1. Rodar `npm run viagem:importar` e conferir no Console os 6 destinos e o `info`.
2. Abrir o site em duas abas, editar um título do roteiro no Console e ver a mudança nas duas sem recarregar.
3. Rodar `npm run viagem:backup` e ver que o `git diff` mostra só o que foi editado, além de uma possível mudança única de formatação nas `coordenadas`, que passam a ocupar várias linhas.
4. Esvaziar as variáveis `VITE_FIREBASE_*` e confirmar que o site lê do arquivo, sem aviso.
