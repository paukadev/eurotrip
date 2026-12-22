# Sino do roteiro cria o lembrete via API do Google Calendar — design

Data: 2026-12-22
Branch: `feat/sino-lembrete-api` (a partir de `origin/main`)

## Objetivo

Hoje o sino de cada item do roteiro abre o formulário do Google Agenda já preenchido, e a
pessoa precisa salvar o evento. Com esta mudança, um toque no sino **cria o evento direto
na agenda** de quem tocou. O evento tem os demais e-mails de `config/autorizados` como
convidados e um aviso **40 minutos antes**. O link do Google não consegue definir lembrete
nem criar o evento sozinho, por isso o sino passa a usar a API do Google Calendar.

## Decisões tomadas

| Tema | Decisão |
|---|---|
| Como criar | Direto pela API do Google Calendar (`events.insert`), no navegador. Sem servidor |
| Quem pode criar | Quem entra com conta Google e está em `config/autorizados` |
| Visitante sem login | O toque abre o popup de login do Google, igual a Documentos (`entrar()`). Depois do login, o fluxo segue |
| Logado, mas não autorizado | A leitura de `config/autorizados` é negada. A linha mostra "Sua conta não tem acesso" e nada é criado |
| Agenda de destino | A agenda principal (`primary`) de quem tocou |
| Convidados | Todos os e-mails de `config/autorizados`, menos o de quem tocou. O Google envia o convite por e-mail (`sendUpdates=all`) |
| Aviso | `reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 40 }] }` para itens com horário |
| Item sem horário | Evento de dia inteiro, com o aviso padrão da agenda (`useDefault: true`). Um aviso 40 min antes da meia-noite não faz sentido |
| Item sem data ou com horário em texto livre | Continua sem sino (regra atual de `googleCalendarUrl`) |
| Duração e fuso | 1h. A hora do roteiro vai sem conversão: `timeZone` é o fuso do aparelho de quem toca (revisado em 2026-12-22; antes era `Europe/Berlin`) |
| Duplicatas | Id do evento fixo por item. Um segundo toque mostra "Já está na sua agenda" |
| Token | O mesmo token do GIS em `googleToken.ts`, agora com os escopos `drive` e `calendar.events` num único consentimento |
| Plataformas | As mesmas em todas: celular e desktop usam a API. O link `calendar.google.com` deixa de ser usado pelo sino |

## Fluxo de um toque

O navegador libera só uma janela por toque, e uma janela aberta depois de um `await`
é bloqueada (a mesma regra que `DocumentList` segue para o token do Drive). Por isso
cada toque abre no máximo uma janela, e a primeira vez pode pedir até três toques:

1. Firebase ou Google não configurados (`documentosConfigurado()` falso): o sino não aparece.
2. Sem usuário logado: `entrar()` abre o popup do Google. Ao entrar, a linha mostra
   "Pronto. Toque no sino de novo para criar o lembrete." Se a pessoa fechar o popup
   (`auth/popup-closed-by-user`), nada aparece.
3. Logado, sem token válido (`tokenValido()` falso): `obterToken()` abre a janela do
   Google com `drive` e `calendar.events`. Ao liberar, a linha mostra "Agenda liberada.
   Toque no sino de novo para criar o lembrete." Janela fechada (`popup_closed`): nada aparece.
4. Logado e com token: `lerAutorizados()` lê `config/autorizados` (permissão negada vira
   `sem-acesso`), e `criarLembrete(evento, convidados, emailProprio)` chama a API e
   devolve `"criado"` ou `"ja-existia"`.
5. O sino acende. Com `"ja-existia"`, a linha também mostra "Já está na sua agenda."

Depois da primeira vez, enquanto o token vale (cerca de 1h), um toque basta.

## Id do evento

O id é o SHA-256, em hex, de `slugDoDestino|AAAA-MM-DD|HH:MM|título` (hora vazia para
itens sem horário), calculado com `crypto.subtle`. O hex usa só caracteres permitidos
pelo Calendar (base32hex: `0-9`, `a-v`) e tem 64 caracteres, dentro do limite de 5 a 1024.

O `activity.id` não serve como base porque é posicional (`berlin-1-atividade-3`) e muda
quando o roteiro é reordenado. Com o hash, mudar o título ou o horário gera um evento
novo, o que é o comportamento certo para um item que mudou.

### Conflito (409)

O Google mantém o id de um evento apagado, com `status: "cancelled"`. Então, quando o
insert devolve 409:

- `events.get(id)`. Se `status` não for `cancelled`, o resultado é `"ja-existia"`.
- Se for `cancelled`, `events.patch(id)` com o corpo completo e `status: "confirmed"`
  (com `sendUpdates=all`). O resultado é `"criado"`.

## Corpo do evento

```json
{
  "id": "<sha256 hex>",
  "summary": "<título do item>",
  "location": "<nome do destino>",
  "start": { "dateTime": "2027-01-03T10:00:00", "timeZone": "Europe/Berlin" },
  "end":   { "dateTime": "2027-01-03T11:00:00", "timeZone": "Europe/Berlin" },
  "attendees": [{ "email": "outra@pessoa.com" }],
  "reminders": { "useDefault": false, "overrides": [{ "method": "popup", "minutes": 40 }] }
}
```

Sem horário: `start: { "date": "2027-01-31" }`, `end: { "date": "2027-02-01" }` e
`reminders: { "useDefault": true }`. Com `dateTime` sem deslocamento e `timeZone`
explícito, a API faz a conversão de fuso, então o horário de verão não precisa de
cálculo no app. Sem convidados (lista só com quem tocou), `attendees` é omitido.

## Unidades

### `src/data/calendarReminder.ts` (existe)

- Remove `googleCalendarUrl` e os testes dela: o sino era o único uso.
- Ganha `podeAgendar(input: ReminderInput): boolean`, síncrona, para o botão decidir se
  aparece (com data, e sem hora ou com hora `HH:MM` válida).
- Ganha `eventoDoCalendario(input: ReminderInput & { slug: string }): Promise<EventoCalendario | undefined>`.
  Ela reaproveita a mesma leitura de data e hora (`parseTime`, regra de "não posicionável")
  e devolve o corpo acima sem `attendees`, que são adicionados por `criarLembrete`. É
  assíncrona por causa do `crypto.subtle.digest`.

### `src/data/autorizados.ts` (novo)

- `lerAutorizados(deps?): Promise<string[]>` faz `getDoc(doc(db, "config", "autorizados"))`
  e devolve `emails` em minúsculas, sem repetições e sem valores vazios.
- Erro `permission-denied` → lança `ErroLembrete("sem-acesso")`.
- Documento ausente ou sem `emails` → lista vazia.

### `src/data/googleCalendarApi.ts` (novo)

No mesmo estilo de `drive.ts`, com `fetch` e `obterToken` injetáveis para teste.

- `criarLembrete(evento, convidados, emailProprio, deps?): Promise<"criado" | "ja-existia">`.
- `POST https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all`.
- Convidados: `convidados` menos `emailProprio` (comparação em minúsculas).
- 401: `descartarToken()`, pede um token novo e tenta uma única vez mais.
- 409: segue a regra de conflito acima.
- Outros status: lança `ErroLembrete("falhou")`.

### `src/data/googleToken.ts` (existe)

- `ESCOPOS_DRIVE` vira `ESCOPOS_GOOGLE = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events"`.
- O resto não muda. Quem já autorizou só o Drive vê o consentimento uma vez, com a
  agenda incluída (`prompt: ""` pede só o que falta).

### `src/components/destination/CalendarReminderButton.tsx` (existe)

- Deixa de ser um `<a>` e vira um `<button type="button">`.
- Recebe `activity`, `slug`, `location` (o nome do destino) e `onAviso(aviso | null)`.
  O aviso (`{ texto, tom: "info" | "warn" }`) é desenhado pela linha do item, que é dona
  do grid (ver `ItineraryByDay`).
- Estados do botão: `ocioso → trabalhando → aceso`.
  - `trabalhando`: `aria-busy="true"`, `disabled` e um pulso suave no sino (respeitando
    `prefers-reduced-motion`).
  - `aceso`: lit do design system (`--accent-strong`, `--accent-dim`, `--accent-border`,
    glow), com o rótulo "Lembrete de X criado na agenda". Continua clicável, e outro toque
    só confirma "Já está na sua agenda."
- `aria-label` no estado ocioso: "Criar lembrete de X na agenda".
- Usa `entrar` e uma função nova `usuarioAtual()` de `auth.ts`
  (`getAuth(app).currentUser`), para não abrir um listener por linha.
- Chama `prepararToken()` ao montar (idempotente), para o script do Google já estar
  carregado quando a janela do token precisar abrir dentro do toque.
- Aparece só quando `documentosConfigurado()` é verdadeiro e o item é posicionável
  (`podeAgendar(input)`, síncrona, em `calendarReminder.ts`).

### `src/components/destination/ItineraryByDay.tsx` (existe)

- Passa `slug={stay.slug}` e `onAviso` ao botão. O layout da coluna `bell` não muda.
- A linha guarda o aviso e o desenha num `<span role="status">` em `grid-column: 4 / -1`
  (abaixo do título), em `--text-3`, ou `--warn` para "Sua conta não tem acesso."

### `firestore.rules` (existe)

```
match /config/autorizados {
  allow read: if autorizado();
  allow write: if false;
}
```

Fica antes do coringa `/{document=**}`, que continua negando todo o resto.

## Erros

| Situação | Comportamento |
|---|---|
| Popup de login fechado | Volta ao estado ocioso, sem mensagem |
| Janela de consentimento fechada | Volta ao estado ocioso, sem mensagem |
| Não autorizado (`permission-denied`) | "Sua conta não tem acesso" |
| API 401 | Descarta o token, tenta uma vez mais. Se falhar de novo, mensagem genérica |
| API 403, 5xx, rede | "Não foi possível criar. Tente de novo." |
| Evento já existe | "Já está na sua agenda" e o sino acende |

## Passos manuais (README)

1. Google Cloud, no projeto do client OAuth: ativar a **Google Calendar API**.
2. Tela de consentimento do OAuth: incluir o escopo
   `https://www.googleapis.com/auth/calendar.events`. Se o app estiver em modo de teste,
   as contas de `config/autorizados` precisam estar em "Usuários de teste".
3. Publicar as regras novas: `firebase deploy --only firestore:rules`.

## Testes

Vitest com mocks, no mesmo padrão de `drive.test.ts`, `auth.test.ts` e
`DocumentsSection.test.tsx`.

- `eventoDoCalendario`
  - com horário: `start` e `end` com `dateTime` na hora do roteiro e o fuso do aparelho, aviso de 40 min;
  - sem horário: dia inteiro com `useDefault: true`;
  - sem data ou com horário em texto livre: `undefined`;
  - id: 64 caracteres hex, igual para a mesma entrada e diferente se a hora ou o
    título mudarem.
- `lerAutorizados`: normaliza (minúsculas, sem repetição e sem vazios); `permission-denied`
  vira `sem-acesso`; documento ausente vira lista vazia.
- `criarLembrete`
  - URL com `sendUpdates=all` e corpo com convidados sem o próprio e-mail;
  - sem `attendees` quando não sobra convidado;
  - 409 com evento ativo → `"ja-existia"`;
  - 409 com evento cancelado → `patch` com `status: "confirmed"` → `"criado"`;
  - 401 → descarta o token e tenta de novo uma vez;
  - 500 → `ErroLembrete("falhou")`.
- `CalendarReminderButton` (com `auth`, `autorizados` e `googleCalendarApi` mockados)
  - anônimo: o toque chama `entrar()` e depois cria → sino aceso;
  - logado: cria sem pedir login;
  - `"ja-existia"` → "Já está na sua agenda";
  - `sem-acesso` → "Sua conta não tem acesso";
  - popup fechado → volta ao ocioso, sem mensagem;
  - item sem data → sem botão; Firebase não configurado → sem botão.
- `npm run test` e `npm run build`.

Validação manual depois do deploy (só a conta real exercita a API): criar um lembrete,
conferir na agenda o aviso de 40 min e os convidados, tocar de novo para ver "Já está na
sua agenda", e tocar com uma conta fora da lista para ver "Sua conta não tem acesso".

## Fora do escopo

- Saber, ao abrir a página, quais itens já têm evento (exigiria uma chamada à API por
  item). O sino só acende depois do toque, na sessão atual.
- Atualizar ou apagar eventos quando o roteiro mudar.
- Escolher outra agenda além da principal.
