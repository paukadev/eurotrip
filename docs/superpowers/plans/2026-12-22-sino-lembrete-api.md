# Sino do roteiro cria o lembrete via API do Google Calendar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um toque no sino de um item do roteiro cria o evento na agenda principal de quem tocou, com os demais e-mails de `config/autorizados` como convidados e aviso 40 min antes.

**Architecture:** Tudo no navegador. `calendarReminder.ts` monta o corpo do evento (id = SHA-256 do item), `autorizados.ts` lê a lista no Firestore, `googleCalendarApi.ts` chama a API REST v3 do Calendar com o token do GIS (`googleToken.ts`, agora com `calendar.events`). O `CalendarReminderButton` orquestra login → token → criação, uma janela por toque, e a linha do roteiro mostra o aviso.

**Tech Stack:** React 19 + Vite + TypeScript, CSS Modules, Firebase Auth/Firestore (SDK web), Google Identity Services, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-sino-lembrete-api-design.md`

## Global Constraints

- Fuso dos eventos: `Europe/Berlin`. Duração: 1h. Item sem horário: dia inteiro com `reminders: { useDefault: true }`.
- Aviso: `reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 40 }] }`.
- Endpoint: `https://www.googleapis.com/calendar/v3/calendars/primary/events`, com `sendUpdates=all` no insert e no patch.
- Escopos do token: `"https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events"`.
- Uma janela (login ou token) por toque; nada de abrir janela depois de um `await`.
- Textos (pt-BR, exatos): "Criar lembrete de X na agenda", "Lembrete de X criado na agenda", "Pronto. Toque no sino de novo para criar o lembrete.", "Agenda liberada. Toque no sino de novo para criar o lembrete.", "Já está na sua agenda.", "Sua conta não tem acesso.", "Não foi possível criar o lembrete. Tente de novo."
- Design system (`.interface-design/system.md`): só tokens, um acento âmbar; aceso = lit (`--accent-*` + glow).
- Testes passam pelo type-check do `npm run build` (o `tsconfig.app.json` inclui `src`): mocks tipados.
- Verificação final: `npm run test` e `npm run build` limpos.

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/data/calendarReminder.ts` (modifica) | `podeAgendar` e `eventoDoCalendario`; remove `googleCalendarUrl` |
| `src/data/autorizados.ts` (novo) | `lerAutorizados()` lê `config/autorizados` |
| `src/data/googleCalendarApi.ts` (novo) | `ErroLembrete` e `criarLembrete()` (insert, 409 → get/patch, 401 → repete) |
| `src/data/googleToken.ts` (modifica) | `ESCOPOS_GOOGLE` com drive + calendar.events |
| `src/data/auth.ts` (modifica) | `usuarioAtual()` |
| `src/components/destination/CalendarReminderButton.tsx` + `.module.css` (modifica) | botão com estados e fluxo de um toque |
| `src/components/destination/ItineraryByDay.tsx` + `.module.css` (modifica) | passa `slug`/`onAviso`, desenha o aviso |
| `firestore.rules` (modifica) | leitura de `config/autorizados` para autorizados |
| `README.md`, `.interface-design/system.md` (modifica) | passos manuais e padrão do sino |

---

### Task 1: Corpo do evento em `calendarReminder.ts`

**Files:**
- Modify: `src/data/calendarReminder.ts`
- Test: `src/data/calendarReminder.test.ts` (reescrito)

**Interfaces:**
- Consumes: `CalendarDate`, `calendarDateToUTCMillis` de `./calendar`.
- Produces:
  - `export interface ReminderInput { title: string; date?: CalendarDate; time?: string; location?: string }` (já existe)
  - `export type Momento = { dateTime: string; timeZone: string } | { date: string }`
  - `export interface EventoCalendario { id: string; summary: string; location?: string; start: Momento; end: Momento; reminders: { useDefault: true } | { useDefault: false; overrides: { method: "popup"; minutes: number }[] } }`
  - `export function podeAgendar(input: ReminderInput): boolean`
  - `export async function eventoDoCalendario(input: ReminderInput & { slug: string }): Promise<EventoCalendario | undefined>`
  - `googleCalendarUrl` continua exportada nesta task (o botão ainda a usa); sai na Task 5.

- [ ] **Step 1: Write the failing tests**

Substitua todo o conteúdo de `src/data/calendarReminder.test.ts`. O ambiente é `node` porque `crypto.subtle.digest` no jsdom rejeita o `Uint8Array` de outro realm.

```ts
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseCalendarDate } from "./calendar";
import { eventoDoCalendario, podeAgendar } from "./calendarReminder";

const d = (iso: string) => parseCalendarDate(iso)!;

describe("podeAgendar", () => {
  it("aceita item com data, com ou sem hora HH:MM", () => {
    expect(podeAgendar({ title: "Castelo", date: d("2027-01-03"), time: "10:00" })).toBe(true);
    expect(podeAgendar({ title: "Café", date: d("2027-01-02"), time: "9:05" })).toBe(true);
    expect(podeAgendar({ title: "Museu", date: d("2027-01-31") })).toBe(true);
  });

  it("recusa item sem data ou com hora em texto livre", () => {
    expect(podeAgendar({ title: "Algo", time: "10:00" })).toBe(false);
    expect(podeAgendar({ title: "Trem", date: d("2027-01-02"), time: "06:23 → 10:21" })).toBe(false);
    expect(podeAgendar({ title: "Trem", date: d("2027-01-02"), time: "25:00" })).toBe(false);
  });
});

describe("eventoDoCalendario", () => {
  it("monta um evento de 1h em Europe/Berlin com aviso 40 min antes", async () => {
    const evento = await eventoDoCalendario({
      slug: "praga",
      title: "Castelo",
      date: d("2027-01-03"),
      time: "10:00",
      location: "Praga",
    });
    expect(evento).toMatchObject({
      summary: "Castelo",
      location: "Praga",
      start: { dateTime: "2027-01-03T10:00:00", timeZone: "Europe/Berlin" },
      end: { dateTime: "2027-01-03T11:00:00", timeZone: "Europe/Berlin" },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 40 }] },
    });
  });

  it("vira o dia e o ano quando o evento passa da meia-noite", async () => {
    const evento = await eventoDoCalendario({ slug: "berlin", title: "Réveillon", date: d("2026-12-31"), time: "23:30" });
    expect(evento?.end).toEqual({ dateTime: "2027-01-01T00:30:00", timeZone: "Europe/Berlin" });
  });

  it("monta um evento de dia inteiro com o aviso padrão quando não há hora", async () => {
    const evento = await eventoDoCalendario({ slug: "viena", title: "Museu", date: d("2027-01-31") });
    expect(evento).toMatchObject({
      start: { date: "2027-01-31" },
      end: { date: "2027-02-01" },
      reminders: { useDefault: true },
    });
    expect(evento).not.toHaveProperty("location");
  });

  it("devolve undefined para item que não dá para posicionar", async () => {
    await expect(eventoDoCalendario({ slug: "x", title: "Algo" })).resolves.toBeUndefined();
    await expect(
      eventoDoCalendario({ slug: "x", title: "Trem", date: d("2027-01-02"), time: "06:23 → 10:21" }),
    ).resolves.toBeUndefined();
  });

  it("usa um id hex de 64 caracteres, estável para o mesmo item", async () => {
    const base = { slug: "praga", title: "Castelo", date: d("2027-01-03"), time: "10:00" };
    const a = await eventoDoCalendario(base);
    const b = await eventoDoCalendario({ ...base, time: "10:00", location: "Outra" });
    expect(a?.id).toMatch(/^[0-9a-f]{64}$/);
    expect(b?.id).toBe(a?.id);
  });

  it("trata 9:05 e 09:05 como o mesmo horário", async () => {
    const a = await eventoDoCalendario({ slug: "praga", title: "Café", date: d("2027-01-02"), time: "9:05" });
    const b = await eventoDoCalendario({ slug: "praga", title: "Café", date: d("2027-01-02"), time: "09:05" });
    expect(a?.id).toBe(b?.id);
  });

  it("muda o id quando muda o destino, a data, a hora ou o título", async () => {
    const base = { slug: "praga", title: "Castelo", date: d("2027-01-03"), time: "10:00" };
    const id = (await eventoDoCalendario(base))?.id;
    expect((await eventoDoCalendario({ ...base, slug: "viena" }))?.id).not.toBe(id);
    expect((await eventoDoCalendario({ ...base, date: d("2027-01-04") }))?.id).not.toBe(id);
    expect((await eventoDoCalendario({ ...base, time: "11:00" }))?.id).not.toBe(id);
    expect((await eventoDoCalendario({ ...base, title: "Ponte" }))?.id).not.toBe(id);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/calendarReminder.test.ts`
Expected: FAIL — `podeAgendar`/`eventoDoCalendario` não são exportadas.

- [ ] **Step 3: Implement**

Em `src/data/calendarReminder.ts`, mantenha `TRIP_TIME_ZONE`, `HOUR_MS`, `DAY_MS`, `TIME_PATTERN`, `ReminderInput`, `pad`, `parseTime`, `stamp` e `googleCalendarUrl` como estão, e acrescente no fim do arquivo:

```ts
export type Momento = { dateTime: string; timeZone: string } | { date: string };

export interface EventoCalendario {
  id: string;
  summary: string;
  location?: string;
  start: Momento;
  end: Momento;
  reminders: { useDefault: true } | { useDefault: false; overrides: { method: "popup"; minutes: number }[] };
}

const AVISO_MINUTOS = 40;

/** O item tem data e, se tiver hora, ela está no formato HH:MM. */
export function podeAgendar({ date, time }: ReminderInput): boolean {
  if (!date) return false;
  return time === undefined || time === "" || parseTime(time) !== undefined;
}

/** `millis` (hora de parede guardada como UTC) como "AAAA-MM-DD". */
function dataIso(millis: number): string {
  const t = new Date(millis);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** `millis` (hora de parede guardada como UTC) como "AAAA-MM-DDTHH:MM:00", sem fuso. */
function dataHoraIso(millis: number): string {
  const t = new Date(millis);
  return `${dataIso(millis)}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:00`;
}

/** SHA-256 em hex: só 0-9a-f, que o Calendar aceita como id (base32hex). */
async function idDoEvento(chave: string): Promise<string> {
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave));
  return Array.from(new Uint8Array(resumo), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Corpo do `events.insert` para um item do roteiro, sem convidados (quem chama acrescenta).
 * O id vem do destino, da data, da hora e do título: o `activity.id` é posicional e muda
 * quando o roteiro é reordenado.
 */
export async function eventoDoCalendario(
  input: ReminderInput & { slug: string },
): Promise<EventoCalendario | undefined> {
  const { slug, title, date, time, location } = input;
  if (!date || !podeAgendar(input)) return undefined;

  const inicioDoDia = calendarDateToUTCMillis(date);
  const hora = time ? parseTime(time) : undefined;
  const horaNormal = hora ? `${pad(hora.hours)}:${pad(hora.minutes)}` : "";
  const id = await idDoEvento(`${slug}|${dataIso(inicioDoDia)}|${horaNormal}|${title}`);
  const base = { id, summary: title, ...(location ? { location } : {}) };

  if (!hora) {
    return {
      ...base,
      start: { date: dataIso(inicioDoDia) },
      end: { date: dataIso(inicioDoDia + DAY_MS) },
      reminders: { useDefault: true },
    };
  }

  const inicio = inicioDoDia + (hora.hours * 60 + hora.minutes) * 60 * 1000;
  return {
    ...base,
    start: { dateTime: dataHoraIso(inicio), timeZone: TRIP_TIME_ZONE },
    end: { dateTime: dataHoraIso(inicio + HOUR_MS), timeZone: TRIP_TIME_ZONE },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: AVISO_MINUTOS }] },
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/data/calendarReminder.test.ts`
Expected: PASS (9 testes).

- [ ] **Step 5: Commit**

```bash
git add src/data/calendarReminder.ts src/data/calendarReminder.test.ts
git commit -m "Monta o corpo do evento do Google Calendar para um item do roteiro"
```

---

### Task 2: Ler `config/autorizados` e liberar a leitura nas regras

**Files:**
- Create: `src/data/autorizados.ts`
- Create: `src/data/googleCalendarApi.ts` (só `ErroLembrete` nesta task; `criarLembrete` vem na Task 4)
- Modify: `firestore.rules`
- Test: `src/data/autorizados.test.ts`

**Interfaces:**
- Produces:
  - `export type MotivoLembrete = "sem-acesso" | "falhou"`
  - `export class ErroLembrete extends Error { motivo: MotivoLembrete; status?: number }` em `googleCalendarApi.ts`
  - `export async function lerAutorizados(): Promise<string[]>` em `autorizados.ts`

- [ ] **Step 1: Write the failing test**

Crie `src/data/autorizados.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/autorizados.test.ts`
Expected: FAIL — módulos `./autorizados` e `./googleCalendarApi` não existem.

- [ ] **Step 3: Implement**

Crie `src/data/googleCalendarApi.ts` (a Task 4 completa este arquivo):

```ts
export type MotivoLembrete = "sem-acesso" | "falhou";

export class ErroLembrete extends Error {
  constructor(
    public motivo: MotivoLembrete,
    public status?: number,
  ) {
    super(motivo === "sem-acesso" ? "Conta sem acesso." : `O Google Calendar respondeu ${status ?? "?"}.`);
    this.name = "ErroLembrete";
  }
}
```

Crie `src/data/autorizados.ts`:

```ts
import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import { ErroLembrete } from "./googleCalendarApi";

/** E-mails de `config/autorizados`, em minúsculas e sem repetição. Só autorizados conseguem ler. */
export async function lerAutorizados(): Promise<string[]> {
  if (!db) throw new ErroLembrete("falhou");
  let dados: Record<string, unknown> | undefined;
  try {
    const documento = await getDoc(doc(db, "config", "autorizados"));
    dados = documento.exists() ? documento.data() : undefined;
  } catch (erro) {
    throw new ErroLembrete((erro as { code?: string }).code === "permission-denied" ? "sem-acesso" : "falhou");
  }
  const emails = Array.isArray(dados?.emails) ? dados.emails : [];
  const limpos = emails
    .filter((email): email is string => typeof email === "string")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email !== "");
  return [...new Set(limpos)];
}
```

Em `firestore.rules`, logo depois do bloco `match /destinos/{destino}/anexos/{anexo} { ... }` e antes de `match /{document=**}`, acrescente:

```
    match /config/autorizados {
      allow read: if autorizado();
      allow write: if false;
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/data/autorizados.test.ts`
Expected: PASS (4 testes).

- [ ] **Step 5: Commit**

```bash
git add src/data/autorizados.ts src/data/autorizados.test.ts src/data/googleCalendarApi.ts firestore.rules
git commit -m "Lê os e-mails de config/autorizados, liberados só para autorizados"
```

---

### Task 3: Token com o escopo da agenda

**Files:**
- Modify: `src/data/googleToken.ts:3-4` e `:102`
- Test: `src/data/googleToken.test.ts:6` e `:39-47`

**Interfaces:**
- Produces: `export const ESCOPOS_GOOGLE = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events"` (substitui `ESCOPOS_DRIVE`, que não é usado fora de `googleToken.ts` e do teste).

- [ ] **Step 1: Write the failing test**

Em `src/data/googleToken.test.ts`, troque `ESCOPOS_DRIVE` por `ESCOPOS_GOOGLE` no import e substitua o primeiro teste de `describe("obterToken")` por:

```ts
  it("pede os escopos do Drive e da agenda sem forçar a tela de consentimento", async () => {
    definirDicaDeLogin("ana@example.com");
    respostas.push({ access_token: "t1", expires_in: 3600 });
    await expect(obterToken()).resolves.toBe("t1");
    expect(initTokenClient).toHaveBeenCalledWith(expect.objectContaining({ client_id: "cid", scope: ESCOPOS_GOOGLE }));
    expect(ESCOPOS_GOOGLE).toBe(
      "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events",
    );
    // O Google só mostra o consentimento (e o aviso de app não verificado) quando ainda falta concedê-lo.
    expect(pedidos[0]).toEqual({ prompt: "", login_hint: "ana@example.com" });
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/googleToken.test.ts`
Expected: FAIL — `ESCOPOS_GOOGLE` não é exportado.

- [ ] **Step 3: Implement**

Em `src/data/googleToken.ts`, troque as linhas 3-4 por:

```ts
// Escopo amplo do Drive: drive.file não enxerga a pasta compartilhada (criada fora do app) e o upload volta 404.
// calendar.events: o sino do roteiro cria o lembrete na agenda de quem tocou.
export const ESCOPOS_GOOGLE =
  "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events";
```

e, em `pedirToken`, `scope: ESCOPOS_DRIVE,` por `scope: ESCOPOS_GOOGLE,`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/data/googleToken.test.ts` e `npx tsc -b`
Expected: PASS, sem erro de tipo (nenhum outro arquivo usa `ESCOPOS_DRIVE`).

- [ ] **Step 5: Commit**

```bash
git add src/data/googleToken.ts src/data/googleToken.test.ts
git commit -m "Pede o escopo da agenda junto com o do Drive"
```

---

### Task 4: `criarLembrete` na API do Calendar

**Files:**
- Modify: `src/data/googleCalendarApi.ts`
- Test: `src/data/googleCalendarApi.test.ts`

**Interfaces:**
- Consumes: `EventoCalendario` (Task 1), `ErroLembrete` (Task 2), `obterToken`/`descartarToken` de `./googleToken`.
- Produces:
  - `export interface CalendarDeps { fetch: typeof fetch; obterToken: () => Promise<string>; descartarToken: () => void }`
  - `export type ResultadoLembrete = "criado" | "ja-existia"`
  - `export async function criarLembrete(evento: EventoCalendario, convidados: string[], emailProprio: string, deps?: CalendarDeps): Promise<ResultadoLembrete>`

- [ ] **Step 1: Write the failing test**

Crie `src/data/googleCalendarApi.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { EventoCalendario } from "./calendarReminder";
import { ErroLembrete, criarLembrete, type CalendarDeps } from "./googleCalendarApi";

type Deps = CalendarDeps & {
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
  };
}

function chamada(d: Deps, indice: number) {
  const [url, init] = d.fetch.mock.calls[indice];
  const i = init as { method: string; headers: Record<string, string>; body?: string };
  return { url: String(url), metodo: i.method, headers: i.headers, corpo: i.body ? JSON.parse(i.body) : undefined };
}

const EVENTO: EventoCalendario = {
  id: "a".repeat(64),
  summary: "Castelo",
  location: "Praga",
  start: { dateTime: "2027-01-03T10:00:00", timeZone: "Europe/Berlin" },
  end: { dateTime: "2027-01-03T11:00:00", timeZone: "Europe/Berlin" },
  reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 40 }] },
};
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status });

describe("criarLembrete", () => {
  it("cria o evento na agenda principal convidando os outros autorizados", async () => {
    const d = deps([json({ id: EVENTO.id })]);
    await expect(
      criarLembrete(EVENTO, ["ana@example.com", "bia@example.com", "caio@example.com"], "Ana@Example.com", d),
    ).resolves.toBe("criado");

    const c = chamada(d, 0);
    expect(c.url).toBe(`${API}?sendUpdates=all`);
    expect(c.metodo).toBe("POST");
    expect(c.headers.Authorization).toBe("Bearer t1");
    expect(c.headers["Content-Type"]).toBe("application/json; charset=UTF-8");
    expect(c.corpo).toEqual({
      ...EVENTO,
      attendees: [{ email: "bia@example.com" }, { email: "caio@example.com" }],
    });
  });

  it("omite attendees quando não sobra ninguém para convidar", async () => {
    const d = deps([json({})]);
    await criarLembrete(EVENTO, ["ana@example.com"], "ana@example.com", d);
    expect(chamada(d, 0).corpo).not.toHaveProperty("attendees");
  });

  it("responde ja-existia quando o evento já está ativo na agenda", async () => {
    const d = deps([json({}, 409), json({ id: EVENTO.id, status: "confirmed" })]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).resolves.toBe("ja-existia");
    expect(chamada(d, 1)).toMatchObject({ url: `${API}/${EVENTO.id}`, metodo: "GET" });
  });

  it("reativa o evento apagado antes (o Google guarda o id como cancelado)", async () => {
    const d = deps([json({}, 409), json({ id: EVENTO.id, status: "cancelled" }), json({ id: EVENTO.id })]);
    await expect(criarLembrete(EVENTO, ["bia@example.com"], "ana@example.com", d)).resolves.toBe("criado");
    const patch = chamada(d, 2);
    expect(patch.url).toBe(`${API}/${EVENTO.id}?sendUpdates=all`);
    expect(patch.metodo).toBe("PATCH");
    expect(patch.corpo).toEqual({ ...EVENTO, attendees: [{ email: "bia@example.com" }], status: "confirmed" });
  });

  it("renova o token e repete uma única vez depois de um 401", async () => {
    const d = deps([new Response(null, { status: 401 }), json({})]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).resolves.toBe("criado");
    expect(d.descartarToken).toHaveBeenCalledTimes(1);
    expect(chamada(d, 1).headers.Authorization).toBe("Bearer t2");
  });

  it("falha com ErroLembrete em outros status", async () => {
    const d = deps([new Response(null, { status: 500 })]);
    const erro = await criarLembrete(EVENTO, [], "ana@example.com", d).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroLembrete);
    expect(erro).toMatchObject({ motivo: "falhou", status: 500 });
  });

  it("falha quando o GET depois do 409 não dá certo", async () => {
    const d = deps([json({}, 409), new Response(null, { status: 404 })]);
    await expect(criarLembrete(EVENTO, [], "ana@example.com", d)).rejects.toMatchObject({ motivo: "falhou", status: 404 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/data/googleCalendarApi.test.ts`
Expected: FAIL — `criarLembrete` não é exportada.

- [ ] **Step 3: Implement**

Substitua `src/data/googleCalendarApi.ts` por:

```ts
import type { EventoCalendario } from "./calendarReminder";
import { descartarToken, obterToken } from "./googleToken";

const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export type MotivoLembrete = "sem-acesso" | "falhou";
export type ResultadoLembrete = "criado" | "ja-existia";

export class ErroLembrete extends Error {
  constructor(
    public motivo: MotivoLembrete,
    public status?: number,
  ) {
    super(motivo === "sem-acesso" ? "Conta sem acesso." : `O Google Calendar respondeu ${status ?? "?"}.`);
    this.name = "ErroLembrete";
  }
}

export interface CalendarDeps {
  fetch: typeof fetch;
  obterToken: () => Promise<string>;
  descartarToken: () => void;
}

function depsPadrao(): CalendarDeps {
  return { fetch: (...args) => fetch(...args), obterToken, descartarToken };
}

/** Chama a API com o token; um 401 renova o token e repete uma única vez. Não lança por status. */
async function chamar(deps: CalendarDeps, url: string, metodo: string, corpo?: unknown): Promise<Response> {
  const tentar = async () =>
    deps.fetch(url, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${await deps.obterToken()}`,
        ...(corpo === undefined ? {} : { "Content-Type": "application/json; charset=UTF-8" }),
      },
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    });
  let resposta = await tentar();
  if (resposta.status === 401) {
    deps.descartarToken();
    resposta = await tentar();
  }
  return resposta;
}

/**
 * Cria o evento na agenda principal de quem está logado, convidando os outros e-mails.
 * O id fixo do evento evita duplicatas: um 409 vira "ja-existia", ou reativa o evento que
 * a pessoa apagou antes (o Google guarda o id com status "cancelled").
 */
export async function criarLembrete(
  evento: EventoCalendario,
  convidados: string[],
  emailProprio: string,
  deps: CalendarDeps = depsPadrao(),
): Promise<ResultadoLembrete> {
  const proprio = emailProprio.trim().toLowerCase();
  const attendees = convidados.filter((email) => email !== proprio).map((email) => ({ email }));
  const corpo = attendees.length > 0 ? { ...evento, attendees } : { ...evento };

  const insert = await chamar(deps, `${API}?sendUpdates=all`, "POST", corpo);
  if (insert.ok) return "criado";
  if (insert.status !== 409) throw new ErroLembrete("falhou", insert.status);

  const url = `${API}/${encodeURIComponent(evento.id)}`;
  const atual = await chamar(deps, url, "GET");
  if (!atual.ok) throw new ErroLembrete("falhou", atual.status);
  const { status } = (await atual.json()) as { status?: unknown };
  if (status !== "cancelled") return "ja-existia";

  const patch = await chamar(deps, `${url}?sendUpdates=all`, "PATCH", { ...corpo, status: "confirmed" });
  if (!patch.ok) throw new ErroLembrete("falhou", patch.status);
  return "criado";
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/data/googleCalendarApi.test.ts src/data/autorizados.test.ts`
Expected: PASS (7 + 4 testes).

- [ ] **Step 5: Commit**

```bash
git add src/data/googleCalendarApi.ts src/data/googleCalendarApi.test.ts
git commit -m "Cria o lembrete na agenda pela API do Google Calendar"
```

---

### Task 5: Sino orquestra login, token e criação; a linha mostra o aviso

**Files:**
- Modify: `src/data/auth.ts`, `src/data/auth.test.ts`
- Modify: `src/data/calendarReminder.ts` (remove `googleCalendarUrl` e `stamp`)
- Modify: `src/components/destination/CalendarReminderButton.tsx`, `CalendarReminderButton.module.css`
- Modify: `src/components/destination/ItineraryByDay.tsx`, `ItineraryByDay.module.css`
- Modify: `src/components/destination/destination.test.tsx` (tira os testes do sino antigo)
- Test: `src/components/destination/CalendarReminderButton.test.tsx`

**Interfaces:**
- Consumes: `podeAgendar`, `eventoDoCalendario` (Task 1); `lerAutorizados` (Task 2); `ErroLembrete`, `criarLembrete` (Task 4); `tokenValido`, `obterToken`, `prepararToken` de `googleToken`; `documentosConfigurado` de `driveConfig`; `entrar` de `auth`.
- Produces:
  - `export function usuarioAtual(): Usuario | null` em `auth.ts`
  - `export interface Aviso { texto: string; tom: "info" | "warn" }` e `CalendarReminderButton({ activity, slug, location, onAviso })` em `CalendarReminderButton.tsx`

- [ ] **Step 1: Write the failing tests**

Em `src/data/auth.test.ts`, troque o mock de `getAuth` para `getAuth: vi.fn(() => estado.auth),`, acrescente `auth: {} as { currentUser?: { email: string | null } | null },` ao objeto de `vi.hoisted`, importe `usuarioAtual` junto de `ouvirUsuario` e acrescente no fim do arquivo:

```ts
describe("usuarioAtual", () => {
  it("lê o usuário logado agora, sem abrir listener", () => {
    estado.auth = { currentUser: { email: "ana@example.com" } };
    expect(usuarioAtual()).toEqual({ email: "ana@example.com" });
    estado.auth = { currentUser: null };
    expect(usuarioAtual()).toBeNull();
  });
});
```

Crie `src/components/destination/CalendarReminderButton.test.tsx`:

```tsx
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as auth from "../../data/auth";
import * as autorizados from "../../data/autorizados";
import * as reminder from "../../data/calendarReminder";
import * as api from "../../data/googleCalendarApi";
import * as config from "../../data/driveConfig";
import * as token from "../../data/googleToken";
import type { EventoCalendario } from "../../data/calendarReminder";
import { date, makeActivity, makeStay } from "../../test/fixtures";
import { ItineraryByDay } from "./ItineraryByDay";

vi.mock("../../data/driveConfig", () => ({ documentosConfigurado: vi.fn(() => true) }));
vi.mock("../../data/auth", () => ({ usuarioAtual: vi.fn(), entrar: vi.fn() }));
vi.mock("../../data/googleToken", () => ({
  prepararToken: vi.fn(),
  tokenValido: vi.fn(() => true),
  obterToken: vi.fn(),
}));
vi.mock("../../data/autorizados", () => ({ lerAutorizados: vi.fn() }));
vi.mock("../../data/calendarReminder", async (original) => ({
  ...(await original<typeof import("../../data/calendarReminder")>()),
  eventoDoCalendario: vi.fn(),
}));
vi.mock("../../data/googleCalendarApi", async (original) => ({
  ...(await original<typeof import("../../data/googleCalendarApi")>()),
  criarLembrete: vi.fn(),
}));

const mAuth = vi.mocked(auth);
const mAutorizados = vi.mocked(autorizados);
const mReminder = vi.mocked(reminder);
const mApi = vi.mocked(api);
const mConfig = vi.mocked(config);
const mToken = vi.mocked(token);

const EVENTO = { id: "e1" } as EventoCalendario;
const stay = makeStay({
  slug: "praga",
  startDate: date("2027-01-03"),
  endDate: date("2027-01-03"),
  itinerary: [makeActivity({ id: "a1", date: date("2027-01-03"), time: "10:00", title: "Castelo" })],
});

const sino = () => screen.getByRole("button", { name: /lembrete de Castelo/ });
const renderizar = () => render(<ItineraryByDay stay={stay} today={date("2026-12-21")} />);

beforeEach(() => {
  vi.clearAllMocks();
  mConfig.documentosConfigurado.mockReturnValue(true);
  mAuth.usuarioAtual.mockReturnValue({ email: "ana@example.com" });
  mToken.tokenValido.mockReturnValue(true);
  mReminder.eventoDoCalendario.mockResolvedValue(EVENTO);
  mAutorizados.lerAutorizados.mockResolvedValue(["ana@example.com", "bia@example.com"]);
  mApi.criarLembrete.mockResolvedValue("criado");
});

describe("CalendarReminderButton", () => {
  it("logado e com token: cria o lembrete e acende o sino", async () => {
    renderizar();
    expect(sino()).toHaveAccessibleName("Criar lembrete de Castelo na agenda");
    fireEvent.click(sino());

    await waitFor(() => expect(sino()).toHaveAccessibleName("Lembrete de Castelo criado na agenda"));
    expect(mReminder.eventoDoCalendario).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "praga", title: "Castelo", time: "10:00", location: stay.name }),
    );
    expect(mApi.criarLembrete).toHaveBeenCalledWith(EVENTO, ["ana@example.com", "bia@example.com"], "ana@example.com");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("anônimo: o toque só faz login e pede outro toque", async () => {
    mAuth.usuarioAtual.mockReturnValue(null);
    mAuth.entrar.mockResolvedValue();
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("status")).toHaveTextContent("Pronto. Toque no sino de novo para criar o lembrete.");
    expect(mAuth.entrar).toHaveBeenCalledTimes(1);
    expect(mToken.obterToken).not.toHaveBeenCalled();
    expect(mApi.criarLembrete).not.toHaveBeenCalled();
  });

  it("login cancelado: volta ao normal sem mensagem", async () => {
    mAuth.usuarioAtual.mockReturnValue(null);
    mAuth.entrar.mockRejectedValue(Object.assign(new Error("x"), { code: "auth/popup-closed-by-user" }));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(mAuth.entrar).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
    expect(sino()).not.toBeDisabled();
  });

  it("sem token: o toque só libera a agenda e pede outro toque", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockResolvedValue("t1");
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Agenda liberada. Toque no sino de novo para criar o lembrete.",
    );
    expect(mApi.criarLembrete).not.toHaveBeenCalled();
  });

  it("janela do token fechada: volta ao normal sem mensagem", async () => {
    mToken.tokenValido.mockReturnValue(false);
    mToken.obterToken.mockRejectedValue(new Error("popup_closed"));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(mToken.obterToken).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("evento que já existia: acende e avisa", async () => {
    mApi.criarLembrete.mockResolvedValue("ja-existia");
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("status")).toHaveTextContent("Já está na sua agenda.");
    expect(sino()).toHaveAccessibleName("Lembrete de Castelo criado na agenda");
  });

  it("conta fora da lista: avisa que não tem acesso", async () => {
    mAutorizados.lerAutorizados.mockRejectedValue(new api.ErroLembrete("sem-acesso"));
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("status")).toHaveTextContent("Sua conta não tem acesso.");
    expect(mApi.criarLembrete).not.toHaveBeenCalled();
    expect(sino()).toHaveAccessibleName("Criar lembrete de Castelo na agenda");
  });

  it("erro da API: mensagem genérica", async () => {
    mApi.criarLembrete.mockRejectedValue(new api.ErroLembrete("falhou", 500));
    renderizar();
    fireEvent.click(sino());

    expect(await screen.findByRole("status")).toHaveTextContent("Não foi possível criar o lembrete. Tente de novo.");
  });

  it("fica ocupado enquanto cria", async () => {
    let concluir: (r: "criado") => void = () => {};
    mApi.criarLembrete.mockReturnValue(new Promise((resolve) => (concluir = resolve)));
    renderizar();
    fireEvent.click(sino());

    await waitFor(() => expect(sino()).toHaveAttribute("aria-busy", "true"));
    expect(sino()).toBeDisabled();
    concluir("criado");
    await waitFor(() => expect(sino()).not.toBeDisabled());
  });

  it("não aparece sem configuração nem para item sem data ou com hora em texto livre", () => {
    mConfig.documentosConfigurado.mockReturnValue(false);
    const { unmount } = renderizar();
    expect(screen.queryByRole("button", { name: /lembrete/ })).toBeNull();
    unmount();

    mConfig.documentosConfigurado.mockReturnValue(true);
    const livre = makeStay({
      startDate: date("2027-01-02"),
      endDate: date("2027-01-02"),
      itinerary: [makeActivity({ id: "f1", date: date("2027-01-02"), time: "06:23 → 10:21", title: "Trem" })],
    });
    render(<ItineraryByDay stay={livre} today={date("2026-12-21")} />);
    expect(screen.queryByRole("button", { name: /lembrete/ })).toBeNull();
  });

  it("carrega o script do Google ao montar", () => {
    renderizar();
    expect(mToken.prepararToken).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/data/auth.test.ts src/components/destination/CalendarReminderButton.test.tsx`
Expected: FAIL — `usuarioAtual` não existe e o sino ainda é um link.

- [ ] **Step 3: Implement**

Em `src/data/auth.ts`, acrescente depois de `ouvirUsuario`:

```ts
/** Quem está logado neste instante, sem abrir listener (o sino do roteiro lê no toque). */
export function usuarioAtual(): Usuario | null {
  if (!app) return null;
  const email = getAuth(app).currentUser?.email;
  return email ? { email } : null;
}
```

Em `src/data/calendarReminder.ts`, apague `stamp` e `googleCalendarUrl` (e o comentário de cada uma). `ReminderInput`, `parseTime`, `pad` e as constantes continuam.

Substitua `src/components/destination/CalendarReminderButton.tsx` por:

```tsx
import { useEffect, useState } from "react";
import { entrar, usuarioAtual } from "../../data/auth";
import { lerAutorizados } from "../../data/autorizados";
import { eventoDoCalendario, podeAgendar } from "../../data/calendarReminder";
import { documentosConfigurado } from "../../data/driveConfig";
import { ErroLembrete, criarLembrete } from "../../data/googleCalendarApi";
import { obterToken, prepararToken, tokenValido } from "../../data/googleToken";
import type { Activity } from "../../data/trip";
import { Glyph } from "./glyphs";
import styles from "./CalendarReminderButton.module.css";

export interface Aviso {
  texto: string;
  tom: "info" | "warn";
}

type Estado = "ocioso" | "trabalhando" | "aceso";

const FALHOU: Aviso = { texto: "Não foi possível criar o lembrete. Tente de novo.", tom: "info" };

/**
 * Sino que cria o lembrete do item na agenda de quem toca, convidando os outros
 * autorizados, com aviso 40 min antes. O navegador libera uma janela por toque:
 * sem login, o toque só faz login; sem token, só libera a agenda; o toque seguinte cria.
 */
export function CalendarReminderButton({
  activity,
  slug,
  location,
  onAviso,
}: {
  activity: Activity;
  slug: string;
  location?: string;
  onAviso: (aviso: Aviso | null) => void;
}) {
  const [estado, setEstado] = useState<Estado>("ocioso");
  const visivel = documentosConfigurado() && podeAgendar({ title: activity.title, date: activity.date, time: activity.time });

  useEffect(() => {
    if (visivel) prepararToken();
  }, [visivel]);

  if (!visivel) return null;

  async function tocar() {
    onAviso(null);
    const usuario = usuarioAtual();
    if (!usuario) {
      try {
        await entrar();
        onAviso({ texto: "Pronto. Toque no sino de novo para criar o lembrete.", tom: "info" });
      } catch (erro) {
        if ((erro as { code?: string }).code !== "auth/popup-closed-by-user") onAviso(FALHOU);
      }
      return;
    }

    if (!tokenValido()) {
      try {
        await obterToken();
        onAviso({ texto: "Agenda liberada. Toque no sino de novo para criar o lembrete.", tom: "info" });
      } catch (erro) {
        if ((erro as Error).message !== "popup_closed") onAviso(FALHOU);
      }
      return;
    }

    // Um segundo toque num sino aceso que falhe deve deixá-lo aceso.
    const voltar: Estado = estado === "aceso" ? "aceso" : "ocioso";
    setEstado("trabalhando");
    try {
      const evento = await eventoDoCalendario({
        slug,
        title: activity.title,
        date: activity.date,
        time: activity.time,
        location,
      });
      if (!evento) {
        setEstado(voltar);
        return;
      }
      const convidados = await lerAutorizados();
      const resultado = await criarLembrete(evento, convidados, usuario.email);
      setEstado("aceso");
      if (resultado === "ja-existia") onAviso({ texto: "Já está na sua agenda.", tom: "info" });
    } catch (erro) {
      setEstado(voltar);
      const semAcesso = erro instanceof ErroLembrete && erro.motivo === "sem-acesso";
      onAviso(semAcesso ? { texto: "Sua conta não tem acesso.", tom: "warn" } : FALHOU);
    }
  }

  const aceso = estado === "aceso";
  const label = aceso ? `Lembrete de ${activity.title} criado na agenda` : `Criar lembrete de ${activity.title} na agenda`;
  return (
    <button
      type="button"
      className={`${styles.bell} ${aceso ? styles.aceso : ""} ${estado === "trabalhando" ? styles.trabalhando : ""}`}
      aria-label={label}
      title={label}
      aria-busy={estado === "trabalhando" ? true : undefined}
      disabled={estado === "trabalhando"}
      onClick={() => void tocar()}
    >
      <Glyph name="bell" />
    </button>
  );
}
```

Em `src/components/destination/CalendarReminderButton.module.css`, acrescente ao `.bell` existente `background: transparent; padding: 0; font: inherit; cursor: pointer;` (o `.bell` era um `<a>`), e no fim do arquivo:

```css
.bell:disabled {
  cursor: progress;
}

/* Lembrete criado: o lampião acende (lit do design system) */
.aceso {
  color: var(--accent-strong);
  background: var(--accent-dim);
  border-color: var(--accent-border);
  box-shadow: 0 0 12px -3px var(--accent-glow);
}

/* Criando: o sino pulsa devagar */
.trabalhando svg {
  animation: pulso 1.1s ease-in-out infinite;
}

@keyframes pulso {
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .trabalhando svg {
    animation: none;
    opacity: 0.6;
  }
}
```

Em `src/components/destination/ItineraryByDay.tsx`:
- importe `useState` de `"react"` e `type Aviso` de `"./CalendarReminderButton"`;
- troque a assinatura de `ActivityRow` para `({ activity, city, slug, showDate }: { activity: Activity; city: string; slug: string; showDate?: boolean })` e, no início do corpo, `const [aviso, setAviso] = useState<Aviso | null>(null);`;
- troque `<CalendarReminderButton activity={activity} location={city} />` por `<CalendarReminderButton activity={activity} slug={slug} location={city} onAviso={setAviso} />`;
- depois do bloco `{hasMeta && (...)}`, antes de `</li>`, acrescente:

```tsx
      {aviso && (
        <span role="status" className={`${styles.aviso} ${aviso.tom === "warn" ? styles.avisoWarn : ""}`}>
          {aviso.texto}
        </span>
      )}
```

- nas duas chamadas `<ActivityRow ... city={stay.name} ...>`, acrescente `slug={stay.slug}`.

Em `src/components/destination/ItineraryByDay.module.css`, antes do `@media (max-width: 30rem)`:

```css
/* Aviso do sino: abaixo do título, na largura do título + meta */
.aviso {
  grid-column: 4 / -1;
  color: var(--text-3);
  font-size: 0.75rem;
  line-height: 1.4;
}

.avisoWarn {
  color: var(--warn);
}
```

Em `src/components/destination/destination.test.tsx`, apague os testes `"offers a bell that opens Google Calendar at the activity's day and time"`, `"shows no bell for an activity it cannot place on the calendar"` e o `describe("on a phone", ...)` inteiro, e volte o import para `import { describe, expect, it } from "vitest";` (eles agora vivem em `CalendarReminderButton.test.tsx`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test` e `npm run build`
Expected: todos os testes passam; build sem erro de tipo.

- [ ] **Step 5: Commit**

```bash
git add src/data/auth.ts src/data/auth.test.ts src/data/calendarReminder.ts src/components/destination/CalendarReminderButton.tsx src/components/destination/CalendarReminderButton.module.css src/components/destination/CalendarReminderButton.test.tsx src/components/destination/ItineraryByDay.tsx src/components/destination/ItineraryByDay.module.css src/components/destination/destination.test.tsx
git commit -m "Faz o sino do roteiro criar o lembrete na agenda com os autorizados e aviso de 40 min"
```

---

### Task 6: Documentação

**Files:**
- Modify: `README.md` (seção "Documentos (Google Drive)")
- Modify: `.interface-design/system.md` (padrão "Calendar reminder bell")

- [ ] **Step 1: README**

Na seção "Documentos (Google Drive)" do `README.md`:
- no passo 2, troque "ative a **Google Drive API**." por "ative a **Google Drive API** e a **Google Calendar API**.";
- no passo 3, troque "com o escopo `https://www.googleapis.com/auth/drive`" por "com os escopos `https://www.googleapis.com/auth/drive` e `https://www.googleapis.com/auth/calendar.events`";
- no fim da seção, antes de "Para tirar um anexo", acrescente:

```markdown
O sino de cada item do roteiro usa a mesma configuração: um toque cria o evento na agenda
de quem tocou, convida os outros e-mails de `config/autorizados` e põe um aviso 40 min
antes. Na primeira vez, o toque pede o login e depois a liberação da agenda (uma janela
por toque); as regras do Firestore liberam a leitura de `config/autorizados` só para
quem está na lista.
```

- [ ] **Step 2: system.md**

Em `.interface-design/system.md`, substitua o item "**Calendar reminder bell**" por:

```markdown
- **Calendar reminder bell** (`CalendarReminderButton`): icon-only 1.5rem round
  `<button>` in the itinerary row's first grid column (`bell time glyph title meta`),
  before the time. Unlit by default (`--text-3`, solid `--border-1`); lights on
  hover/focus; `.aceso` (lit: accent-dim fill, accent-border, glow) after the reminder is
  created; `.trabalhando` pulses the glyph (static under reduced motion). 44px hit area
  via `::after`. One popup per tap: login, then Google token, then the next tap creates
  the event via the Calendar API (`googleCalendarApi.ts`). Its message renders in the row
  as `.aviso` (`grid-column: 4 / -1`, `--text-3`; `.avisoWarn` uses `--warn`). Hidden
  when Documentos isn't configured or the activity has no date / a free-form time.
```

- [ ] **Step 3: Commit**

```bash
git add README.md .interface-design/system.md
git commit -m "Documenta o sino que cria o lembrete na agenda"
```

---

## Verificação final

- `npm run test` e `npm run build` limpos.
- Passos manuais (do usuário, depois do merge): ativar a Google Calendar API, incluir `calendar.events` na tela de consentimento, `firebase deploy --only firestore:rules`; criar um lembrete real e conferir convidados e aviso de 40 min.
