# Seção Financeiro na home — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar à home uma seção Financeiro. Nela, os dois casais lançam gastos pagos em nome de todos, veem a lista em tempo real, excluem lançamentos e veem quem deve quanto a quem.

**Architecture:** Os gastos ficam numa coleção `financeiro` do Firebase Firestore, acessada direto do navegador. O site continua estático no GitHub Pages. Cada arquivo tem um papel:
- `acerto.ts`: funções puras (cálculo do acerto, leitura do valor digitado, formatação em reais);
- `firebase.ts`: lê a config das variáveis `VITE_FIREBASE_*` e expõe `db`, que é `null` sem config;
- `financeiro.ts`: único módulo que fala com o Firestore;
- `FinanceSection.tsx`: monta a interface.

O `public/viagem.json` não muda.

**Tech Stack:** React 18, TypeScript, Vite, CSS Modules, Vitest + Testing Library, `firebase` (SDK web modular: `firebase/app` e `firebase/firestore`).

**Spec:** `docs/superpowers/specs/2026-12-21-financeiro-design.md`

## Global Constraints

- **Única dependência nova:** `firebase`. Importar só de `firebase/app` e `firebase/firestore`.
- **Coleção:** `financeiro`. Campos: `casal` (string, 1 a 40 caracteres), `valor` (number, > 0 e ≤ 1.000.000, em BRL), `descricao` (string, 1 a 120 caracteres), `criadoEm` (`serverTimestamp()`).
- **Só BRL.** Não há campo de moeda.
- **Sem autenticação nem código de acesso.** A proteção está só nas regras do Firestore.
- **Só `financeiro.ts` importa `firebase/firestore`** para ler e gravar dados. `firebase.ts` só inicializa.
- **Variáveis:** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`. Se faltar alguma, `db = null` e a seção mostra o aviso de "não configurado".
- **Dinheiro em centavos inteiros** dentro de `calcularAcerto`. A saída é em reais.
- **Divisão:** cada casal paga `total / número de casais distintos`.
- **Cores e espaçamentos:** só os tokens de `src/index.css` (`--surface-*`, `--text-*`, `--border-*`, `--accent*`, `--warn*`, `--sp-*`, `--r-*`, `--font-mono`). Nunca verde nem vermelho.
- **Textos da interface em português.**
- **Testes:** Vitest, arquivo `*.test.ts(x)` ao lado do código. Rodar com `npx vitest run <arquivo>`. Usar `fireEvent`, porque o repositório não tem `user-event`.
- **Commits** em português, assunto curto no imperativo, terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/data/acerto.ts` | Tipos `NovoGasto`/`Gasto`. Funções puras `calcularAcerto`, `parseValor`, `formatReais`. Sem React, sem Firebase. |
| `src/data/acerto.test.ts` | Testes das funções puras. |
| `src/data/firebase.ts` | `lerConfig(env)` e `db` (Firestore ou `null`). |
| `src/data/firebase.test.ts` | Testes de `lerConfig` e de `db === null` nos testes. |
| `src/data/financeiro.ts` | `financeiroConfigurado`, `ouvirGastos`, `incluirGasto`, `excluirGasto`. |
| `firestore.rules` | Regras de segurança, versionadas no repositório. |
| `vite.config.ts` | Modificado: `test.env` zera as `VITE_FIREBASE_*` para os testes nunca tocarem no Firestore real. |
| `src/components/home/FinanceSection.tsx` | A seção: resumo, formulário e lista, com estados de carregando, erro e não configurado. |
| `src/components/home/FinanceSection.module.css` | Estilos da seção. |
| `src/components/home/FinanceSection.test.tsx` | Testes da seção com `financeiro.ts` mockado. |
| `src/pages/HomePage.tsx` | Modificado: inclui `<FinanceSection />` entre `ExchangeSection` e `ConsolidatedChecklist`. |
| `src/pages/HomePage.test.tsx` | Modificado: testa a seção no estado "não configurado". |
| `.compozy/tasks/eurotrip-app/adrs/adr-007.md` | Nova ADR: exceção à ADR-002. |
| `README.md` | Modificado: seção de configuração do Firebase. |
| `.github/workflows/deploy.yml` | Modificado: repassa os secrets `VITE_FIREBASE_*` ao build. |

---

### Task 1: Cálculo do acerto, leitura do valor e formatação

**Files:**
- Create: `src/data/acerto.ts`
- Test: `src/data/acerto.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces:
  ```ts
  export interface NovoGasto { casal: string; valor: number; descricao: string }
  export interface Gasto extends NovoGasto { id: string; criadoEm: Date | null }
  export interface Acerto {
    totalGeral: number;
    parte: number;
    porCasal: { casal: string; pago: number; saldo: number }[];
    transferencias: { de: string; para: string; valor: number }[];
  }
  export function calcularAcerto(gastos: Pick<NovoGasto, "casal" | "valor">[]): Acerto;
  export function parseValor(texto: string): number | null;
  export function formatReais(valor: number): string; // "R$ 1.234,56", com espaço comum
  ```

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/data/acerto.test.ts`:

```ts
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
    ["12.50", 12.5],
    [" R$ 80,00 ", 80],
  ])("lê %j como %d", (texto, esperado) => {
    expect(parseValor(texto)).toBe(esperado);
  });

  it.each(["", "0", "0,00", "-5", "abc", "1,234", "1.234", "1000001"])("rejeita %j", (texto) => {
    expect(parseValor(texto)).toBeNull();
  });
});

describe("formatReais", () => {
  it("formata com separadores brasileiros e espaço comum", () => {
    expect(formatReais(1234.5)).toBe("R$ 1.234,50");
    expect(formatReais(0)).toBe("R$ 0,00");
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/data/acerto.test.ts`
Expected: FAIL com "Failed to resolve import ./acerto".

- [ ] **Step 3: Implementar**

Criar `src/data/acerto.ts`:

```ts
export interface NovoGasto {
  casal: string;
  valor: number;
  descricao: string;
}

export interface Gasto extends NovoGasto {
  id: string;
  criadoEm: Date | null;
}

export interface Acerto {
  totalGeral: number;
  parte: number;
  porCasal: { casal: string; pago: number; saldo: number }[];
  transferencias: { de: string; para: string; valor: number }[];
}

const VALOR_MAXIMO = 1_000_000;

export function calcularAcerto(gastos: Pick<NovoGasto, "casal" | "valor">[]): Acerto {
  const pagoCentavos = new Map<string, number>();
  for (const gasto of gastos) {
    pagoCentavos.set(gasto.casal, (pagoCentavos.get(gasto.casal) ?? 0) + Math.round(gasto.valor * 100));
  }

  const casais = [...pagoCentavos.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const totalCentavos = casais.reduce((soma, casal) => soma + (pagoCentavos.get(casal) ?? 0), 0);
  const parteCentavos = casais.length > 0 ? totalCentavos / casais.length : 0;

  const saldos = casais.map((casal) => {
    const pago = pagoCentavos.get(casal) ?? 0;
    return { casal, pago, saldo: Math.round(pago - parteCentavos) };
  });

  const credores = saldos
    .filter((s) => s.saldo > 0)
    .map((s) => ({ casal: s.casal, resto: s.saldo }))
    .sort((a, b) => b.resto - a.resto);
  const devedores = saldos
    .filter((s) => s.saldo < 0)
    .map((s) => ({ casal: s.casal, resto: -s.saldo }))
    .sort((a, b) => b.resto - a.resto);

  const transferencias: Acerto["transferencias"] = [];
  let i = 0;
  let j = 0;
  while (i < devedores.length && j < credores.length) {
    const valor = Math.min(devedores[i].resto, credores[j].resto);
    if (valor > 0) transferencias.push({ de: devedores[i].casal, para: credores[j].casal, valor: valor / 100 });
    devedores[i].resto -= valor;
    credores[j].resto -= valor;
    if (devedores[i].resto === 0) i += 1;
    if (credores[j].resto === 0) j += 1;
  }

  return {
    totalGeral: totalCentavos / 100,
    parte: Math.round(parteCentavos) / 100,
    porCasal: saldos.map((s) => ({ casal: s.casal, pago: s.pago / 100, saldo: s.saldo / 100 })),
    transferencias,
  };
}

/** Aceita "1234", "1234,56", "1.234,56" e "12.50"; devolve null se não for um valor válido. */
export function parseValor(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, "");
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) return null;
  const valor = Number(normalizado);
  return valor > 0 && valor <= VALOR_MAXIMO ? valor : null;
}

const reais = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatReais(valor: number): string {
  return `R$ ${reais.format(valor)}`;
}
```

Conferência de `"1,234"`:
- tem vírgula, então vira `1.234`;
- a regex aceita no máximo 2 casas decimais, então `1.234` é rejeitado e a função devolve `null`.

Conferência de `"1.234"`:
- não tem vírgula, então fica `1.234`;
- 3 casas decimais, rejeitado, `null`.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/data/acerto.test.ts`
Expected: PASS em todos os testes.

- [ ] **Step 5: Commit**

```bash
git add src/data/acerto.ts src/data/acerto.test.ts
git commit -m "Adiciona cálculo do acerto entre casais"
```

---

### Task 2: Camada de dados do Firestore

**Files:**
- Modify: `package.json`, `package-lock.json` (via `npm install firebase`)
- Modify: `vite.config.ts` (bloco `test`)
- Create: `src/data/firebase.ts`
- Create: `src/data/financeiro.ts`
- Create: `firestore.rules`
- Test: `src/data/firebase.test.ts`

**Interfaces:**
- Consumes: `NovoGasto`, `Gasto` de `src/data/acerto.ts` (Task 1).
- Produces:
  ```ts
  // src/data/firebase.ts
  export function lerConfig(env: Record<string, unknown>): FirebaseOptions | null;
  export const db: Firestore | null;
  // src/data/financeiro.ts
  export function financeiroConfigurado(): boolean;
  export function ouvirGastos(onDados: (gastos: Gasto[]) => void, onErro: (erro: Error) => void): () => void;
  export function incluirGasto(novo: NovoGasto): Promise<void>;
  export function excluirGasto(id: string): Promise<void>;
  ```
  `ouvirGastos` entrega os gastos ordenados por `criadoEm` decrescente.

- [ ] **Step 1: Instalar o SDK**

Run: `npm install firebase`
Expected: `firebase` aparece em `dependencies` no `package.json`.

- [ ] **Step 2: Isolar os testes do Firestore real**

Em `vite.config.ts`, dentro do bloco `test`, depois de `exclude`, acrescentar:

```ts
    // Os testes nunca tocam o Firestore real, mesmo com .env.local presente.
    env: {
      VITE_FIREBASE_API_KEY: "",
      VITE_FIREBASE_AUTH_DOMAIN: "",
      VITE_FIREBASE_PROJECT_ID: "",
      VITE_FIREBASE_APP_ID: "",
    },
```

- [ ] **Step 3: Escrever o teste que falha**

Criar `src/data/firebase.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { db, lerConfig } from "./firebase";

const completo = {
  VITE_FIREBASE_API_KEY: "chave",
  VITE_FIREBASE_AUTH_DOMAIN: "eurotrip.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "eurotrip",
  VITE_FIREBASE_APP_ID: "1:123:web:abc",
};

describe("lerConfig", () => {
  it("monta a config quando as quatro variáveis existem", () => {
    expect(lerConfig(completo)).toEqual({
      apiKey: "chave",
      authDomain: "eurotrip.firebaseapp.com",
      projectId: "eurotrip",
      appId: "1:123:web:abc",
    });
  });

  it.each(Object.keys(completo))("devolve null sem %s", (chave) => {
    expect(lerConfig({ ...completo, [chave]: undefined })).toBeNull();
    expect(lerConfig({ ...completo, [chave]: "  " })).toBeNull();
  });
});

describe("db", () => {
  it("é null nos testes (variáveis zeradas no vite.config.ts)", () => {
    expect(db).toBeNull();
  });
});
```

- [ ] **Step 4: Rodar e confirmar que falha**

Run: `npx vitest run src/data/firebase.test.ts`
Expected: FAIL com "Failed to resolve import ./firebase".

- [ ] **Step 5: Implementar `firebase.ts`**

Criar `src/data/firebase.ts`:

```ts
import { initializeApp, type FirebaseOptions } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";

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

const config = lerConfig(import.meta.env);

export const db: Firestore | null = config ? getFirestore(initializeApp(config)) : null;
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run src/data/firebase.test.ts`
Expected: PASS. Se o teste de `db` falhar com `.env.local` presente, conferir o bloco `test.env` do Step 2.

- [ ] **Step 7: Implementar `financeiro.ts`**

Criar `src/data/financeiro.ts`:

```ts
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type { Gasto, NovoGasto } from "./acerto";

const COLECAO = "financeiro";

function exigirDb() {
  if (!db) throw new Error("Financeiro não configurado.");
  return db;
}

export function financeiroConfigurado(): boolean {
  return db !== null;
}

export function ouvirGastos(onDados: (gastos: Gasto[]) => void, onErro: (erro: Error) => void): () => void {
  if (!db) {
    onErro(new Error("Financeiro não configurado."));
    return () => {};
  }
  const consulta = query(collection(db, COLECAO), orderBy("criadoEm", "desc"));
  return onSnapshot(
    consulta,
    (snapshot) => {
      onDados(
        snapshot.docs.map((documento) => {
          // "estimate" dá uma data local ao lançamento recém-criado, antes da confirmação do servidor.
          const dados = documento.data({ serverTimestamps: "estimate" });
          const criadoEm = dados.criadoEm as Timestamp | null | undefined;
          return {
            id: documento.id,
            casal: String(dados.casal ?? ""),
            valor: Number(dados.valor ?? 0),
            descricao: String(dados.descricao ?? ""),
            criadoEm: criadoEm ? criadoEm.toDate() : null,
          };
        }),
      );
    },
    onErro,
  );
}

export async function incluirGasto(novo: NovoGasto): Promise<void> {
  await addDoc(collection(exigirDb(), COLECAO), {
    casal: novo.casal,
    valor: novo.valor,
    descricao: novo.descricao,
    criadoEm: serverTimestamp(),
  });
}

export async function excluirGasto(id: string): Promise<void> {
  await deleteDoc(doc(exigirDb(), COLECAO, id));
}
```

Esse módulo não tem teste unitário próprio: é uma casca fina sobre o SDK. Seu contrato é exercitado pelos testes da Task 3 (via mock) e pela verificação manual da Task 5.

- [ ] **Step 8: Criar as regras do Firestore**

Criar `firestore.rules`:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /financeiro/{id} {
      allow read: if true;
      allow delete: if true;
      allow update: if false;
      allow create: if request.resource.data.keys().hasOnly(['casal', 'valor', 'descricao', 'criadoEm'])
        && request.resource.data.keys().hasAll(['casal', 'valor', 'descricao', 'criadoEm'])
        && request.resource.data.casal is string
        && request.resource.data.casal.size() >= 1
        && request.resource.data.casal.size() <= 40
        && request.resource.data.valor is number
        && request.resource.data.valor > 0
        && request.resource.data.valor <= 1000000
        && request.resource.data.descricao is string
        && request.resource.data.descricao.size() >= 1
        && request.resource.data.descricao.size() <= 120
        && request.resource.data.criadoEm == request.time;
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

- [ ] **Step 9: Conferir tipos e a suíte inteira**

Run: `npx tsc -b && npx vitest run`
Expected: sem erros de tipo, todos os testes passam.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json vite.config.ts src/data/firebase.ts src/data/firebase.test.ts src/data/financeiro.ts firestore.rules
git commit -m "Adiciona camada de dados do financeiro no Firestore"
```

---

### Task 3: Componente `FinanceSection`

**Files:**
- Create: `src/components/home/FinanceSection.tsx`
- Create: `src/components/home/FinanceSection.module.css`
- Test: `src/components/home/FinanceSection.test.tsx`

**Interfaces:**
- Consumes:
  - de `src/data/acerto.ts`: `calcularAcerto`, `parseValor`, `formatReais` e o tipo `Gasto`;
  - de `src/data/financeiro.ts`: `financeiroConfigurado`, `ouvirGastos`, `incluirGasto`, `excluirGasto`;
  - de `src/components/WarningNotice.tsx`: `WarningNotice` (props `{ warnings: string[] }`, renderiza `role="alert"`).
- Produces: `export function FinanceSection(): JSX.Element`, sem props.

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/components/home/FinanceSection.test.tsx`:

```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Gasto } from "../../data/acerto";
import * as financeiro from "../../data/financeiro";
import { FinanceSection } from "./FinanceSection";

vi.mock("../../data/financeiro", () => ({
  financeiroConfigurado: vi.fn(),
  ouvirGastos: vi.fn(),
  incluirGasto: vi.fn(),
  excluirGasto: vi.fn(),
}));

const mocked = vi.mocked(financeiro);

function gasto(parcial: Partial<Gasto> & Pick<Gasto, "id" | "casal" | "valor" | "descricao">): Gasto {
  return { criadoEm: new Date(2026, 11, 21, 14, 30), ...parcial };
}

const EXEMPLO: Gasto[] = [
  gasto({ id: "2", casal: "Casal B", valor: 1000, descricao: "Hospedagem Praga" }),
  gasto({ id: "1", casal: "Casal A", valor: 2000, descricao: "Passagens" }),
];

function emitir(gastos: Gasto[]) {
  mocked.ouvirGastos.mockImplementation((onDados) => {
    onDados(gastos);
    return () => {};
  });
}

function preencher(campos: { casal?: string; novoCasal?: string; valor?: string; descricao?: string }) {
  if (campos.casal !== undefined) fireEvent.change(screen.getByLabelText("Casal"), { target: { value: campos.casal } });
  if (campos.novoCasal !== undefined)
    fireEvent.change(screen.getByLabelText("Nome do casal"), { target: { value: campos.novoCasal } });
  if (campos.valor !== undefined) fireEvent.change(screen.getByLabelText("Valor (R$)"), { target: { value: campos.valor } });
  if (campos.descricao !== undefined)
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: campos.descricao } });
}

beforeEach(() => {
  mocked.financeiroConfigurado.mockReturnValue(true);
  mocked.incluirGasto.mockResolvedValue(undefined);
  mocked.excluirGasto.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("FinanceSection", () => {
  it("mostra o total por casal, o total geral e quem deve a quem", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    const cards = screen.getAllByTestId("financeiro-casal");
    expect(cards[0]).toHaveTextContent("Casal A");
    expect(cards[0]).toHaveTextContent("R$ 2.000,00");
    expect(cards[1]).toHaveTextContent("Casal B");
    expect(cards[1]).toHaveTextContent("R$ 1.000,00");
    expect(screen.getByTestId("financeiro-total")).toHaveTextContent("R$ 3.000,00");
    expect(screen.getByTestId("financeiro-total")).toHaveTextContent("R$ 1.500,00 por casal");
    expect(screen.getByTestId("financeiro-acerto")).toHaveTextContent("Casal B deve R$ 500,00 a Casal A");
  });

  it("lista os lançamentos na ordem recebida", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    const itens = screen.getAllByTestId("financeiro-item");
    expect(itens[0]).toHaveTextContent("Hospedagem Praga");
    expect(itens[1]).toHaveTextContent("Passagens");
  });

  it("mostra 'Contas zeradas' quando ninguém deve nada", () => {
    emitir([
      gasto({ id: "1", casal: "Casal A", valor: 100, descricao: "x" }),
      gasto({ id: "2", casal: "Casal B", valor: 100, descricao: "y" }),
    ]);
    render(<FinanceSection />);

    expect(screen.getByTestId("financeiro-acerto")).toHaveTextContent("Contas zeradas");
  });

  it("sem lançamentos mostra o estado vazio e pede o nome do casal", () => {
    emitir([]);
    render(<FinanceSection />);

    expect(screen.getByText("Nenhum gasto lançado ainda.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do casal")).toBeInTheDocument();
    expect(screen.queryByLabelText("Casal")).not.toBeInTheDocument();
  });

  it("inclui um gasto de um casal existente e limpa valor e descrição", async () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ casal: "Casal B", valor: "1.234,56", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    await waitFor(() =>
      expect(mocked.incluirGasto).toHaveBeenCalledWith({ casal: "Casal B", valor: 1234.56, descricao: "Jantar" }),
    );
    await waitFor(() => expect(screen.getByLabelText("Valor (R$)")).toHaveValue(""));
    expect(screen.getByLabelText("Descrição")).toHaveValue("");
  });

  it("'+ novo casal' mostra o campo de nome e grava o nome digitado", async () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ casal: "__novo__" });
    preencher({ novoCasal: "  Casal C ", valor: "50", descricao: "Táxi" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    await waitFor(() =>
      expect(mocked.incluirGasto).toHaveBeenCalledWith({ casal: "Casal C", valor: 50, descricao: "Táxi" }),
    );
  });

  it("bloqueia valor zero", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ valor: "0", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(screen.getByText("Informe um valor maior que zero.")).toBeInTheDocument();
    expect(mocked.incluirGasto).not.toHaveBeenCalled();
  });

  it("bloqueia descrição vazia", () => {
    emitir(EXEMPLO);
    render(<FinanceSection />);

    preencher({ valor: "10", descricao: "   " });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(screen.getByText("Informe a descrição.")).toBeInTheDocument();
    expect(mocked.incluirGasto).not.toHaveBeenCalled();
  });

  it("bloqueia novo casal sem nome", () => {
    emitir([]);
    render(<FinanceSection />);

    preencher({ valor: "10", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(screen.getByText("Informe o casal.")).toBeInTheDocument();
    expect(mocked.incluirGasto).not.toHaveBeenCalled();
  });

  it("se a gravação falhar, mostra o erro e mantém o que foi digitado", async () => {
    emitir(EXEMPLO);
    mocked.incluirGasto.mockRejectedValue(new Error("offline"));
    render(<FinanceSection />);

    preencher({ valor: "10", descricao: "Jantar" });
    fireEvent.click(screen.getByRole("button", { name: "Incluir" }));

    expect(await screen.findByText("Não foi possível salvar. Tente de novo.")).toBeInTheDocument();
    expect(screen.getByLabelText("Descrição")).toHaveValue("Jantar");
    expect(screen.getByLabelText("Valor (R$)")).toHaveValue("10");
  });

  it("só exclui depois da confirmação", async () => {
    emitir(EXEMPLO);
    const confirmar = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<FinanceSection />);

    const botao = screen.getByRole("button", { name: "Excluir Passagens" });
    fireEvent.click(botao);
    expect(mocked.excluirGasto).not.toHaveBeenCalled();

    fireEvent.click(botao);
    await waitFor(() => expect(mocked.excluirGasto).toHaveBeenCalledWith("1"));
    expect(confirmar).toHaveBeenCalledTimes(2);
  });

  it("mostra aviso quando a conexão falha", () => {
    mocked.ouvirGastos.mockImplementation((_onDados, onErro) => {
      onErro(new Error("permission-denied"));
      return () => {};
    });
    render(<FinanceSection />);

    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os gastos agora.");
  });

  it("mostra aviso e não conecta quando não está configurado", () => {
    mocked.financeiroConfigurado.mockReturnValue(false);
    render(<FinanceSection />);

    expect(screen.getByRole("alert")).toHaveTextContent("Financeiro não configurado");
    expect(mocked.ouvirGastos).not.toHaveBeenCalled();
  });

  it("mostra 'Carregando gastos…' até chegarem os dados", () => {
    mocked.ouvirGastos.mockImplementation(() => () => {});
    render(<FinanceSection />);

    expect(screen.getByRole("status")).toHaveTextContent("Carregando gastos…");
  });

  it("cancela a assinatura ao desmontar", () => {
    const cancelar = vi.fn();
    mocked.ouvirGastos.mockImplementation(() => cancelar);
    const { unmount } = render(<FinanceSection />);

    unmount();
    expect(cancelar).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/home/FinanceSection.test.tsx`
Expected: FAIL com "Failed to resolve import ./FinanceSection".

- [ ] **Step 3: Implementar o componente**

Criar `src/components/home/FinanceSection.tsx`:

```tsx
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { calcularAcerto, formatReais, parseValor, type Acerto, type Gasto } from "../../data/acerto";
import { excluirGasto, financeiroConfigurado, incluirGasto, ouvirGastos } from "../../data/financeiro";
import { WarningNotice } from "../WarningNotice";
import styles from "./FinanceSection.module.css";

const NOVO = "__novo__";

type State = { phase: "off" } | { phase: "loading" } | { phase: "failed" } | { phase: "ready"; gastos: Gasto[] };

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function FinanceSection() {
  const configurado = financeiroConfigurado();
  const [state, setState] = useState<State>(configurado ? { phase: "loading" } : { phase: "off" });

  useEffect(() => {
    if (!configurado) return;
    return ouvirGastos(
      (gastos) => setState({ phase: "ready", gastos }),
      () => setState({ phase: "failed" }),
    );
  }, [configurado]);

  return (
    <section>
      <h2>Financeiro</h2>
      {state.phase === "off" && (
        <WarningNotice warnings={["Financeiro não configurado: defina as variáveis VITE_FIREBASE_* para ativar."]} />
      )}
      {state.phase === "failed" && <WarningNotice warnings={["Não foi possível carregar os gastos agora."]} />}
      {state.phase === "loading" && (
        <div className={styles.status} role="status">
          Carregando gastos…
        </div>
      )}
      {state.phase === "ready" && <Financas gastos={state.gastos} />}
    </section>
  );
}

function Financas({ gastos }: { gastos: Gasto[] }) {
  const acerto = useMemo(() => calcularAcerto(gastos), [gastos]);
  const casais = acerto.porCasal.map((c) => c.casal);

  return (
    <>
      {gastos.length === 0 ? (
        <p className={styles.vazio}>Nenhum gasto lançado ainda.</p>
      ) : (
        <Resumo acerto={acerto} />
      )}
      <Formulario casais={casais} />
      {gastos.length > 0 && <Lista gastos={gastos} />}
    </>
  );
}

function Resumo({ acerto }: { acerto: Acerto }) {
  const texto =
    acerto.transferencias.length === 0
      ? "Contas zeradas"
      : acerto.transferencias.map((t) => `${t.de} deve ${formatReais(t.valor)} a ${t.para}`).join(" · ");

  return (
    <>
      <div className={styles.cards}>
        {acerto.porCasal.map((c) => (
          <div key={c.casal} className={styles.card} data-testid="financeiro-casal">
            <span className={styles.cardLabel}>{c.casal}</span>
            <span className={styles.cardValue}>{formatReais(c.pago)}</span>
          </div>
        ))}
      </div>
      <p className={styles.total} data-testid="financeiro-total">
        {`Total ${formatReais(acerto.totalGeral)} · ${formatReais(acerto.parte)} por casal`}
      </p>
      <p className={styles.acerto} data-testid="financeiro-acerto">
        {texto}
      </p>
    </>
  );
}

function Formulario({ casais }: { casais: string[] }) {
  const [casalSelecionado, setCasalSelecionado] = useState(casais[0] ?? NOVO);
  const [casalNovo, setCasalNovo] = useState("");
  const [valorTexto, setValorTexto] = useState("");
  const [descricao, setDescricao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const usandoNovo = casais.length === 0 || casalSelecionado === NOVO;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const casal = (usandoNovo ? casalNovo : casalSelecionado).trim();
    const valor = parseValor(valorTexto);
    const texto = descricao.trim();

    if (!casal) return setErro("Informe o casal.");
    if (valor === null) return setErro("Informe um valor maior que zero.");
    if (!texto) return setErro("Informe a descrição.");

    setErro(null);
    setSalvando(true);
    try {
      await incluirGasto({ casal, valor, descricao: texto });
      setValorTexto("");
      setDescricao("");
      if (usandoNovo) {
        setCasalSelecionado(casal);
        setCasalNovo("");
      }
    } catch {
      setErro("Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar} noValidate>
      {casais.length > 0 && (
        <label className={styles.campo}>
          <span>Casal</span>
          <select value={casalSelecionado} onChange={(e) => setCasalSelecionado(e.target.value)}>
            {casais.map((casal) => (
              <option key={casal} value={casal}>
                {casal}
              </option>
            ))}
            <option value={NOVO}>+ novo casal</option>
          </select>
        </label>
      )}
      {usandoNovo && (
        <label className={styles.campo}>
          <span>Nome do casal</span>
          <input value={casalNovo} maxLength={40} onChange={(e) => setCasalNovo(e.target.value)} />
        </label>
      )}
      <label className={styles.campo}>
        <span>Valor (R$)</span>
        <input inputMode="decimal" value={valorTexto} onChange={(e) => setValorTexto(e.target.value)} />
      </label>
      <label className={`${styles.campo} ${styles.campoLargo}`}>
        <span>Descrição</span>
        <input value={descricao} maxLength={120} onChange={(e) => setDescricao(e.target.value)} />
      </label>
      {erro && <p className={styles.erro}>{erro}</p>}
      <button type="submit" className={styles.botao} disabled={salvando}>
        {salvando ? "Salvando…" : "Incluir"}
      </button>
    </form>
  );
}

function Lista({ gastos }: { gastos: Gasto[] }) {
  const [erro, setErro] = useState<string | null>(null);

  async function excluir(gasto: Gasto) {
    if (!window.confirm(`Excluir "${gasto.descricao}" (${formatReais(gasto.valor)})?`)) return;
    setErro(null);
    try {
      await excluirGasto(gasto.id);
    } catch {
      setErro("Não foi possível excluir. Tente de novo.");
    }
  }

  return (
    <>
      {erro && <p className={styles.erro}>{erro}</p>}
      <ul className={styles.lista}>
        {gastos.map((gasto) => (
          <li key={gasto.id} className={styles.item} data-testid="financeiro-item">
            <div className={styles.itemTexto}>
              <span>{gasto.descricao}</span>
              <span className={styles.meta}>
                {gasto.criadoEm ? `${gasto.casal} · ${dataHora.format(gasto.criadoEm)}` : gasto.casal}
              </span>
            </div>
            <span className={styles.itemValor}>{formatReais(gasto.valor)}</span>
            <button
              type="button"
              className={styles.excluir}
              aria-label={`Excluir ${gasto.descricao}`}
              onClick={() => excluir(gasto)}
            >
              Excluir
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
```

Observação sobre `useState(casais[0] ?? NOVO)`: o valor inicial é lido uma única vez. Se a seção abrir vazia, a opção "+ novo casal" fica selecionada quando o select aparecer. Isso é aceitável: o usuário escolhe o casal no select.

- [ ] **Step 4: Escrever os estilos**

Criar `src/components/home/FinanceSection.module.css`:

```css
.status,
.vazio {
  font-size: 0.85rem;
  color: var(--text-3);
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-3) var(--sp-4);
  background: var(--surface-2);
  border: 1px solid var(--border-1);
  border-radius: var(--r-2);
}

.cardLabel {
  font-size: 0.8rem;
  color: var(--text-2);
}

.cardValue {
  font-family: var(--font-mono);
  font-size: 1.25rem;
  color: var(--text-1);
}

.total {
  font-size: 0.85rem;
  color: var(--text-2);
}

.acerto {
  margin-top: var(--sp-2);
  padding: var(--sp-2) var(--sp-3);
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-dim);
  border: 1px solid var(--accent-border);
  border-radius: var(--r-1);
}

.form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--sp-3);
  margin-top: var(--sp-5);
}

.campo {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  font-size: 0.8rem;
  color: var(--text-2);
}

.campoLargo {
  flex: 1 1 14rem;
}

.campo input,
.campo select {
  padding: var(--sp-2) var(--sp-3);
  font: inherit;
  font-size: 0.9rem;
  color: var(--text-1);
  background: var(--surface-inset);
  border: 1px solid var(--border-1);
  border-radius: var(--r-1);
}

.botao {
  padding: var(--sp-2) var(--sp-4);
  font-weight: 600;
  color: var(--text-1);
  background: var(--accent-dim);
  border: 1px solid var(--accent-border);
  border-radius: var(--r-1);
  cursor: pointer;
}

.botao:disabled {
  color: var(--text-muted);
  cursor: progress;
}

.erro {
  flex-basis: 100%;
  font-size: 0.85rem;
  color: var(--warn);
}

.lista {
  list-style: none;
  margin: var(--sp-5) 0 0;
  padding: 0;
}

.item {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-2) 0;
  border-top: 1px solid var(--border-2);
}

.itemTexto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.meta {
  font-size: 0.75rem;
  color: var(--text-3);
}

.itemValor {
  font-family: var(--font-mono);
  color: var(--text-1);
}

.excluir {
  padding: var(--sp-1) var(--sp-2);
  font-size: 0.75rem;
  color: var(--text-3);
  background: transparent;
  border: 1px solid var(--border-1);
  border-radius: var(--r-1);
  cursor: pointer;
}
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run src/components/home/FinanceSection.test.tsx`
Expected: PASS em todos os testes.

- [ ] **Step 6: Commit**

```bash
git add src/components/home/FinanceSection.tsx src/components/home/FinanceSection.module.css src/components/home/FinanceSection.test.tsx
git commit -m "Adiciona seção Financeiro com acerto entre casais"
```

---

### Task 4: Colocar a seção na home

**Files:**
- Modify: `src/pages/HomePage.tsx`
- Test: `src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `FinanceSection` de `src/components/home/FinanceSection.tsx` (Task 3).
- Produces: nada.

- [ ] **Step 1: Escrever o teste que falha**

Em `src/pages/HomePage.test.tsx`, dentro do `describe("HomePage", ...)`, acrescentar no fim:

```tsx
  it("mostra a seção Financeiro, sem Firebase configurado nos testes", async () => {
    stubFetch(JSON.stringify({ title: "Eurotrip", destinos: [stayFixture()] }));
    renderApp();

    expect(await screen.findByRole("heading", { name: "Financeiro" })).toBeInTheDocument();
    expect(screen.getByText(/Financeiro não configurado/)).toBeInTheDocument();
  });
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/pages/HomePage.test.tsx`
Expected: FAIL no novo teste com "Unable to find role="heading" and name "Financeiro"".

- [ ] **Step 3: Incluir a seção**

Em `src/pages/HomePage.tsx`:
- acrescentar o import abaixo do `ExchangeSection`:

  ```tsx
  import { FinanceSection } from "../components/home/FinanceSection";
  ```

- trocar o trecho:

  ```tsx
        <ExchangeSection />
        <ConsolidatedChecklist trip={trip} />
  ```

  por:

  ```tsx
        <ExchangeSection />
        <FinanceSection />
        <ConsolidatedChecklist trip={trip} />
  ```

- [ ] **Step 4: Rodar a suíte inteira e o tipo**

Run: `npx tsc -b && npx vitest run`
Expected: sem erros de tipo, todos os testes passam, inclusive os da `HomePage` que já existiam.

- [ ] **Step 5: Rodar o e2e**

Run: `npm run test:e2e`
Expected: todos passam.

O e2e builda a produção. Se houver `.env.local`, a seção conecta ao Firestore real, só para leitura, e nenhum teste do e2e depende dela. Sem `.env.local`, a seção mostra o aviso de "não configurado".

- [ ] **Step 6: Commit**

```bash
git add src/pages/HomePage.tsx src/pages/HomePage.test.tsx
git commit -m "Exibe a seção Financeiro na home"
```

---

### Task 5: Publicação, ADR e documentação

**Files:**
- Create: `.compozy/tasks/eurotrip-app/adrs/adr-007.md`
- Modify: `.github/workflows/deploy.yml` (passo `npm run build`)
- Modify: `README.md` (nova seção antes de `## Publicando (deploy)` e ajuste do parágrafo de abertura)

**Interfaces:**
- Consumes: os nomes das variáveis `VITE_FIREBASE_*` (Task 2) e o arquivo `firestore.rules` (Task 2).
- Produces: nada.

- [ ] **Step 1: Repassar os secrets ao build**

Em `.github/workflows/deploy.yml`, trocar:

```yaml
      - run: npm run build
        env:
          VITE_BASE_PATH: /eurotrip/
```

por:

```yaml
      - run: npm run build
        env:
          VITE_BASE_PATH: /eurotrip/
          VITE_FIREBASE_API_KEY: ${{ secrets.VITE_FIREBASE_API_KEY }}
          VITE_FIREBASE_AUTH_DOMAIN: ${{ secrets.VITE_FIREBASE_AUTH_DOMAIN }}
          VITE_FIREBASE_PROJECT_ID: ${{ secrets.VITE_FIREBASE_PROJECT_ID }}
          VITE_FIREBASE_APP_ID: ${{ secrets.VITE_FIREBASE_APP_ID }}
```

Sem os secrets, o build continua funcionando e a seção mostra "não configurado".

- [ ] **Step 2: Escrever a ADR-007**

Criar `.compozy/tasks/eurotrip-app/adrs/adr-007.md`:

```markdown
# ADR-007: Gastos compartilhados no Firebase Firestore, acessado pelo cliente

## Status

Accepted

## Date

2026-12-21

## Context

A viagem é feita por dois casais, que precisam registrar quem pagou o quê e ver o acerto
em tempo real, de qualquer celular. A ADR-002 define um site estático sem backend, e o
navegador não consegue gravar no `public/viagem.json` publicado.

## Decision

Os gastos ficam numa coleção `financeiro` do **Firebase Firestore**, lida e gravada
direto do navegador pelo SDK web. A validação fica nas regras versionadas em
`firestore.rules`. O resto do app continua estático e lendo o `viagem.json` (ADR-002 vale
para todo o resto). Sem autenticação, por decisão do usuário.

## Alternatives Considered

### Alternative 1: Gravar no `viagem.json` só no `npm run dev`

- **Why rejected**: só quem roda o projeto localmente inclui gastos; sem tempo real.

### Alternative 2: Netlify Function fazendo commit no GitHub

- **Why rejected**: atraso de 1 a 2 minutos por inclusão, um commit por gasto e mudança
  de hospedagem do GitHub Pages para a Netlify.

### Alternative 3: Supabase

- **Why rejected**: o plano gratuito pausa o projeto após 7 dias sem uso.

## Consequences

### Positive

- Tempo real entre os dois casais, sem backend próprio e sem mudar a hospedagem.

### Negative

- Os gastos ficam fora do git, sem histórico versionado.
- Dependência nova (`firebase`) e configuração manual no Firebase Console.

### Risks

- Quem descobrir a URL pode incluir ou excluir lançamentos. Mitigação: as regras validam
  o formato e negam edição; o risco foi aceito para um site pessoal.

## References

- `docs/superpowers/specs/2026-12-21-financeiro-design.md`; ADR-002.
```

- [ ] **Step 3: Documentar no README**

Em `README.md`:

1. Trocar a frase do parágrafo de abertura:

   > App pessoal, somente-leitura, para acompanhar o roteiro da viagem

   por:

   > App pessoal para acompanhar o roteiro da viagem

2. Acrescentar ao fim do parágrafo de abertura a frase:

   > A exceção é a seção Financeiro, que grava os gastos dos casais no Firebase Firestore (ADR-007).

3. Inserir antes de `## Publicando (deploy)`:

   ````markdown
   ## Financeiro (Firebase)

   A seção Financeiro da home grava os gastos na coleção `financeiro` do Firestore. Sem
   configuração, a seção mostra um aviso e o resto do site funciona normalmente.

   1. No [Firebase Console](https://console.firebase.google.com), crie um projeto,
      adicione um app web e ative o Firestore em modo produção.
   2. Publique as regras de `firestore.rules`: cole o conteúdo em Firestore → Regras, ou
      rode `npx firebase-tools deploy --only firestore:rules`.
   3. Crie o `.env.local` (já ignorado pelo git) com os dados do app web:

      ```bash
      VITE_FIREBASE_API_KEY=...
      VITE_FIREBASE_AUTH_DOMAIN=...
      VITE_FIREBASE_PROJECT_ID=...
      VITE_FIREBASE_APP_ID=...
      ```

   4. Para o site publicado, cadastre as mesmas quatro variáveis em Settings → Secrets and
      variables → Actions. O workflow de deploy as repassa ao build.

   A config do Firebase é pública por natureza. A proteção está nas regras, que validam o
   formato dos lançamentos e proíbem edição.
   ````

- [ ] **Step 4: Verificação manual com Firebase real** (o usuário executa depois de criar o projeto)

1. Rodar `npm run dev` com o `.env.local` preenchido.
2. Abrir a home em duas abas.
3. Numa aba, incluir "Casal A · 2000 · Passagens" e "Casal B · 1000 · Hospedagem".
4. Conferir que a outra aba mostra, sem recarregar, "Casal B deve R$ 500,00 a Casal A".
5. Excluir um lançamento e conferir que some nas duas abas.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/deploy.yml .compozy/tasks/eurotrip-app/adrs/adr-007.md README.md
git commit -m "Documenta configuração do Firebase e registra ADR-007"
```
