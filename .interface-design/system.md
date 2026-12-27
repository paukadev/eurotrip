# Eurotrip — Design System

Dark-only interface for a personal year-end Euro trip control app (React + Vite + TS,
CSS Modules). Read this before adding or restyling any UI; reuse the tokens and patterns
below instead of reinventing them.

## Direction & Feel

**A snowy winter night in Central Europe** (palette "Noite de neve") — cold graphite
dark, ice-blue light like snow under the tram's lamps. Calm and precise. Not a generic
dark dashboard.

- **Committed to dark only** (`color-scheme: dark`). Do not add a light theme unless asked.
- The tension of **warm light in cold dark** is the whole idea — keep the canvas cold
  (cold graphite) and let the single ice-blue accent carry all light/meaning.

## Signature — "lit vs unlit"

The load-bearing idea, reused across components:

- **comprado** (bought/secured) = **lit**: ice-blue fill + glow. The lamp is on.
- **pendente** = **unlit**: dim, transparent, dashed outline. Not yet lit.

Appears in: `ItemStatusBadge` (both variants), `ConsolidatedChecklist` counts (lit vs
dim readouts) and currency proportion bars, Timeline station nodes (light up on hover; the
current city stays lit during the trip) and pending dots, CountdownBanner (a glowing
"lamp" dot), itinerary kind glyphs (bought attraction lit, pending dashed), the itinerary
day header (today lit), RouteMap nodes. Absence/offline also reads as an **unlit dashed
station** (EmptyState, 404, data-source notice). When you show status or emphasis, express
it as light.

## Depth Strategy

**Borders + subtle surface color shifts.** Dark leans on borders, not shadows. One soft
shadow only on the sticky bar and cards (`--shadow-bar`, `--shadow-card`). Do not mix in
dramatic drop shadows.

## Tokens (defined in `src/index.css` `:root`)

Always use these variables — no raw hex in components.

- **Surfaces** (whisper-quiet elevation): `--bg` #0a0e13 · `--surface-1` #10161d (cards) ·
  `--surface-2` #172029 (raised/hover) · `--surface-inset` #06090d (map panel, data rows).
- **Text hierarchy** (snow white → frosted grey): `--text-1` #eef4f8 · `--text-2` #b3c0cd
  (body) · `--text-3` #7a8899 (metadata) · `--text-muted` #535e6b.
- **Borders** (low-opacity, cool): `--border-1` .09 (standard) · `--border-2` .05 (soft) ·
  `--border-3` .16 (emphasis).
- **Accent — ice-blue light (the ONE accent):** `--accent` #7cc4f0 ·
  `--accent-strong` #a6d9f8 · `--accent-dim` rgba(.14) fill · `--accent-border` rgba(.4) ·
  `--accent-glow` rgba(.28). Means warmth / secured / active / interactive.
- **Semantic:** `--warn` #e3a857 (+`--warn-dim`, `--warn-border`) warm amber for
  warnings and out-of-range. Pendente has **no** loud color — it is the unlit state.
- **Spacing** (base 0.25rem): `--sp-1`..`--sp-7` = .25/.5/.75/1/1.5/2/3rem.
- **Radius:** `--r-1` .5rem (inputs/badges) · `--r-2` .875rem (cards) · `--r-3` 1.25rem.
- **Layout:** `--bar-height` = height of the sticky app bar (`calc(3.5rem + 1px)`).
  Anything sticky below the bar uses `top: var(--bar-height)`. If you change the bar's
  padding or the brand mark size, update the token. (The brand link's 44px tap target uses
  negative `margin-block` precisely so it does not grow the bar.)
- **Type:** `--font-sans` (Inter → system) for prose; `--font-mono` (ui-monospace stack)
  with `font-variant-numeric: tabular-nums` for **all** dates, times, counts, money —
  rail-timetable feel.

## Typographic conventions (global in `index.css`)

- `h1`: `clamp(1.55rem, …, 2.1rem)`, weight 650, tracking -0.02em, `--text-1`.
- `h2`: rendered as an **eyebrow** — 0.72rem, uppercase, tracking .14em, `--text-3`, with
  an accent tick via `::before`. All section titles use this automatically.
- `h3`: 0.9rem, weight 600, `--text-1`.
- Data/number-heavy text: monospace + tabular-nums (use `.tabular` or component classes).
- Dates: helpers in `src/components/dateFormat.ts` — `formatWeekdayDayMonth` ("qua 30/12"),
  `formatDayMonth` ("30/12", where the year is implied), `formatWeekdayDateRange`,
  `isoDate` for `<time dateTime>`. Weekdays are pt-BR 3-letter lowercase, computed in UTC.
  Wrap visible dates in `<time dateTime>` when the year is dropped.
- `.sr-only` (global): visually hidden text for decorative glyphs, arrows and readouts whose
  visual form is not readable (dots, bars). Pair every `aria-hidden` visual with it.

## Layout patterns

- **App shell** (`App.tsx` / `App.module.css`): sticky translucent bar (brand + rail
  glyph + `GRU ⇄ BER` pill) → centered `main` (max-width 64rem) → footer. Tests render
  `TripProvider`/`AppRoutes` directly, NOT `App`, so shell changes are test-safe. Keep the
  brand a plain `<a>`, **not** a heading (avoids duplicate `h1` breaking heading queries).
- **Home** (`HomePage.module.css`): one centered column (`max-width: 52rem`,
  `margin-inline: auto`), every section a full-width row stacked at `--sp-5`. No grid, no
  aside. Reading order = time pressure → where & when → money → booking status → loose ends: hero
  (mono eyebrow + h1 + countdown), Timeline, Câmbio, Financeiro, ConsolidatedChecklist,
  GeneralItems. (RouteMap is off the home for now; the component stays.)
- **Data-source notice** (`TripProvider` `.aviso`): rendered inside `main`, above the page,
  52rem wide like the home column — inset bg, dashed `--border-3`, mono 0.78rem, unlit
  dashed dot. Quiet: the data is still shown, just not live.
- **Detail pages** (`DestinationPage.module.css`): narrower 44rem reading column.
- **Sections as cards**: `main section` is globally styled (surface-1, border-1, r-2,
  shadow-card). Just render `<section>` and it's a card.

## Component patterns (reused 2+ times)

- **Booking-item badge** (`ItemStatusBadge.module.css`): pill, mono 0.72rem. `.comprado`
  accent-dim fill + border + glow; `.pendente` transparent, `--text-3`, **dashed**
  `--border-3`.
- **Stat readout pair** (`ConsolidatedChecklist`): two flex pills; first (comprado) lit
  accent, second (pendente) `--surface-2` dim. Mono tabular numbers. Each pill is a
  `<button>` toggle (`aria-expanded`/`aria-controls`, rotating `▸` caret) that opens a
  **breakdown panel** below — inset list (data-row pattern), capped `18rem` + scroll,
  `breakdownIn` fade/slide. Panel border carries lit/unlit: `--accent-border` for
  comprado, **dashed** `--border-3` for pendente. Only one panel open at a time.
- **Rail timeline** (`Timeline.module.css`): `.list` padding-left 1.75rem, vertical rail
  via `.list::before` (accent→border gradient), station node via `.item::before` (0.7rem
  dot) that fills accent + glows on hover. No inner scroll — the page scrolls. Each station
  card is a grid `[city · dates · nights] [pending dots] [chevron]`: short dates without
  year ("30/12 – 02/01", `<time dateTime>` keeps the year); the chevron (text-3 → accent,
  nudges 2px on hover) says the card opens the city. Under 30rem the dates/nights drop
  below the name and the " — " separator hides. **Current city** (during the trip):
  `.current` keeps the node lit, accent border + accent-dim wash, `aria-current="step"`,
  and an "agora" tag. Focus ring uses `outline-offset: -1px` because the list clips overflow.
- **Pending dots** (Timeline): one unlit lamp per item with status `pendente` in that city
  (`pendingItemCount`; `gratuito` is not pending): 0.5rem circles, 1px **dashed**
  `--text-3`, capped at 5 then mono "+N". Visual is `aria-hidden`; `.sr-only` reads
  "N itens em aberto" (deliberately not the word "pendente", which tests query elsewhere).
- **Countdown banner** (`CountdownBanner`): inline-grid — lamp dot | lead line ("Faltam 9
  dias", glowing accent) over a quiet detail line (mono 0.8rem, `--text-2`, the time in
  `--text-1`). Detail = next milestone from `tripMilestone()`: before the trip "chegada em
  Berlin qua 30/12 16:50" (the "Chegada…" itinerary item of the first day, else the
  earliest timed item, else only the date); during it "em Praga · próxima parada Viena qua
  06/01"; after the trip no detail.
- **Currency proportion bar** (`ConsolidatedChecklist`): one inset row per currency, grid
  `code | bar | comprado | pendente` (under 30rem: code + amounts on line 1, bar full-width
  on line 2). The bar's track is the **unlit** state (1px dashed `--border-3`, pill); the
  comprado share fills it **lit** (accent + glow). Amounts pt-BR via `MoneyAmount`/`formatAmount`:
  comprado `--accent-strong`, pendente `--text-2`, zero `--text-muted`. A legend row with lit
  dot / dashed dot labels the columns. Visual row is `aria-hidden`; `.sr-only` keeps the
  sentence "EUR: comprado 473,12 · pendente 72,00" (tests query "EUR: comprado").
- **Itinerary day** (`ItineraryByDay.module.css`): **sticky day header** at
  `top: var(--bar-height)`, bleeding to the card edges (`--day-bleed` = section padding),
  surface-1 + border-bottom; mono "30/12" + weekday in `--text-3`, leading tick (unlit
  `--border-3`). **Today** lights it: accent tick with glow, `--accent-strong` text,
  `--accent-border` underline and a lit "hoje" pill. Activity rows are a grid
  `time | glyph | title | meta` separated by `--border-2`.
- **Kind glyphs** (`destination/glyphs.tsx`): one 16×16 line set (1.5 stroke, currentColor,
  always `aria-hidden`): train, bus, plane, meal, walk, ticket, route, dot, bell, bed, doc, eye,
  download, pin (the map link uses `pin`; no emoji).
  `activityKindGlyph(kind)` / `transferModeGlyph(mode)` map data to glyphs. Shown in a
  round chip (2.5rem, 1.25rem glyph, in itinerary rows; 1.5rem elsewhere): neutral `--text-3`; bought attraction lit (accent-dim fill + border +
  glow); pending attraction unlit (dashed `--border-3`). Reuse this set before drawing a new
  glyph.
- **Booking card** (`Reserva.module.css`, shared by Hospedagem and Translado): inset data card.
  **Lodging:** Top: bed glyph in a 2.5rem
  round chip (`--border-3`) | name (`--text-1` 600, 1rem) over the address (`--text-3`
  0.8rem) | status badge (drops under the name below 30rem). Middle: the **stay rail**, a
  `<dl>`: check-in and check-out (eyebrow `dt`, mono `dd` "sáb 02/01") are stations joined
  by a track with "4 noites" (mono) in the middle; **lit** (accent dots with glow, solid
  accent-border track, nights in `--accent-strong`) when comprado, **unlit** (dashed
  `--border-3`) otherwise. Below 30rem the dates sit side by side and the track takes a full
  row under them. Footer over a `--border-2` rule: amount (mono) left, map link right.
- **Transfer card** (same `Reserva.module.css`): mode glyph chip | "Origem → Destino" (accent
  arrow, `.sr-only` "Translado de … para …") over the mode in mono `--text-3` | status. The
  rail runs from **Partida** to **Chegada** (eyebrow `dt` with the date when given, mono
  1.15rem 600 time), the trip length ("3h58", "~1h22", overnight aware: `lerHorario` in
  `data/horarioTranslado.ts`) in the middle; stations under the times, each in its half.
  Notes after " · " become ticket stubs (mono 0.72rem, `--surface-1`, border-1, r-1). Price
  in the footer. A schedule in another shape falls back to one mono accent line.
- **StayNav** (`StayNav.module.css`): two 44px link pills — "← Anterior · Berlin" /
  "Próximo · Viena →"; label `--text-3`, city `--text-1` 600 with ellipsis, accent arrows,
  hover `--accent-border`.
- **Data rows** (itinerary/lodging/transfer/financeiro entries): `--surface-inset` bg, border-1, r-1; times
  in `.time` = mono accent; titles in `.title` = `--text-1`, `flex: 1 1 auto`.
- **Itinerary day as a line** (`ItineraryByDay.module.css`): the kind-glyph chips are the day's
  stops on one vertical track (`.activity::before` at `--rail-x`, the glyph column centre;
  1.5px `--border-1`, from the first stop's centre to the last; lit `--accent-border` on
  today). Chips are opaque (`--surface-1` under the lit fill) so the track passes behind.
  No row separators. Sticky day header 0.95rem mono with "8 paradas" (`--text-3`) on the
  right.
- **Calendar reminder bell** (`CalendarReminderButton`): icon-only 2.5rem round (1.25rem glyph), quiet when unlit (no ring, `--text-muted`)
  `<button>` in the itinerary row's first grid column (`bell time glyph title meta`),
  before the time. Unlit by default (`--text-3`, solid `--border-1`); lights on
  hover/focus; `.aceso` (lit: accent-dim fill, accent-border, glow) after the reminder is
  created, or from the start when the event is already in the calendar (`useNaAgenda`: one
  events.list over the itinerary dates on open and on each new token; silent on failure); `.trabalhando` pulses the glyph (static under reduced motion). 44px hit area
  via `::after`. One tap does it all: login (which already grants Drive + Calendar), the
  Google token window only if still missing, then creates the event via the Calendar API (`googleCalendarApi.ts`). Its message renders in the row
  as `.aviso` (`grid-column: 4 / -1`, `--text-3`; `.avisoWarn` uses `--warn`). Hidden
  when Documentos isn't configured or the activity has no date / a free-form time.
  A newly created event (not "ja-existia") also raises the toast:
  "Lembrete criado · Castelo, dom 03/01 10:00" (no time for untimed items).
- **Toast** (`Toast.tsx`, one per `ItineraryByDay`): brief success confirmation, a lamp
  switching on. Fixed bottom-center (safe-area aware), pill `--surface-2` + `--accent-border`
  + `--shadow-card` and a soft `--accent-glow`; 0.55rem accent lamp dot (same glow as the
  countdown lamp) + mono tabular text in `--text-1`. Rises 0.5rem and fades in (fade only
  under reduced motion); closes after 4 s or on tap (it is a `<button>`). The
  `role="status"` region (`aria-label="Notificações"`) is always mounted; a new `id`
  restarts the timer. Success only — errors stay inline in the row (`.aviso`).
- **Agenda bar** (`AgendaBar`, on the destination page right after `StayNav`, `margin-bottom`
  `--sp-5`): asks for the calendar session, since browsers only open the Google window inside
  a tap. A section-like card (`--surface-1`, border-1, `--r-2`, `--shadow-card`) holding the
  itinerary **bell chip, unlit** (2.5rem, dashed `--border-3`, `--text-3`) + "Agenda
  desconectada" (`--text-1` 600) over a `--text-3` line + quiet "Agora não" and the lit
  "Conectar agenda" pill, both 44px. Under 36rem the actions take their own full-width row
  (pill stretches, "Agora não" first). Hidden when the token is valid, offline, after a
  network failure on connect, or after "Agora não" (until the tab closes); reappears when
  the 1 h token expires.
- **Documents section** (`DocumentsSection.module.css`): the destination page's documents
  card, after the itinerary. Locked / no-access state = centered inset panel with dashed border-1, an **unlit
  station** (0.9rem, 2px dashed `--border-3`), quiet text and the lit "Entrar com Google"
  pill. Empty list = the same unlit-station panel ("Nenhum documento anexado."). Signed in:
  a mono "N documentos" count (right) over the list; each document is a **ticket stub**:
  grid `glyph chip | name over "Tipo · EXT" | actions`, inset bg, border-1 (border-3 on
  hover/focus-within), `overflow: hidden`. The actions sit past a **dashed tear line**
  (`border-left` dashed `--border-3`) with two half-circle notches (`--surface-1` circles
  centred on the top/bottom edges, clipped by the row). Type glyph in a neutral 2.5rem round
  chip (`anexoGlyph`: Passagem→route, Hospedagem→bed, Ingressos→ticket, Outros→doc). Type
  (mono `--text-3`) and the file extension (tiny mono tag) are neutral — **never lit**, lit
  means "comprado". Visualizar/Baixar are 44px
  icon buttons (`eye`, `download`), unlit until hover/focus (bell look); busy =
  `aria-busy` + pulsing glyph (off under reduced motion). Upload form ("Anexar documento",
  quiet h3) follows Forms: Tipo select + **file slot** + lit "Anexar". The native file input
  is invisible but focusable; a second `<label>` draws a one-line slot (2.75rem): unlit
  dashed `--border-3` with a dashed `upload` chip, "Escolher arquivo" + mono hint "PDF ou
  imagem · até 25 MB" (the hint truncates first). With a file it **lights**: solid
  accent-border, lit `doc` chip, file name (ellipsis) + size. Focus ring on the slot via
  `input:focus-visible + .arquivo`. Footer: signed-in e-mail in mono
  `--text-3` + quiet "Sair". The signed-in part is keyed by `email:slug`, so form and
  list reset when the destination changes.
- **Novo translado** (`NovoTranslado.tsx`, top of the Translado card): the same collapse
  (`NovoRegistro`): Tipo (mode glyph inside), then two `<fieldset>` rows **Origem** and
  **Destino** — legend as a mono uppercase eyebrow with an unlit dashed station dot — each
  Cidade · Estação · Dia · Horário (under 30rem, 2×2). Origem: stay name, stay days (default
  last); Destino: next stay, stay days + the day after (overnight), its day follows Origem's
  until picked. Then Valor · Moeda · lit Salvar. Appended (`arrayUnion`, status pendente)
  to `destinos/{docId}.translados` as `{ modo, origem, destino, status, valor?, moeda? }`,
  each end `{ cidade, estacao, dia: "AAAA-MM-DD", horario: "HH:MM" }` ("" when unknown).
- **Transfer data** (Firestore and `viagem.json`): `{ modo, origem, destino, notas[], valor,
  moeda, status }`. The card's rail reads both ends; arrival date shows only when it is another
  day; duration from days + times (`duracaoTranslado`); stations fall back to cities; `notas`
  are the ticket stubs.
- **Comprado button** (`Reserva.module.css` `.comprar`): only on **pendente** transfers, in
  the card footer (right). An unlit lamp pill — dashed `--border-3`, dashed 0.55rem dot —
  that lights on hover/focus (accent-dim fill, accent-border, glowing dot). Writes
  `compras/{itemId}`; `TripProvider` turns the item comprado, so the badge lights and the
  button disappears. Toast "Translado comprado · Praga → Pilsen".
- **Pendente → comprado** (`ItemStatusBadge` with `onMarcar`, itinerary rows): when the stay
  comes from Firestore, a pendente badge is a `<button>` — same dashed pill, ○ replaced by an
  unlit dashed lamp dot; hover/focus lights it (accent-dim, accent-border, glowing dot); 44px
  hit area via `::after`; sr-only ": marcar X como comprado". Writes `compras/{activityId}`
  (same as transfers); `TripProvider` lights the item. Toast "Roteiro comprado · X"; a failure
  goes in the row's `.aviso` (warn).
- **Editar roteiro** (tap the stop's text): the title is a `<button>` that reads as plain text
  (dotted underline + accent on hover/focus, 44px via negative margin). It reopens the "Novo
  roteiro" collapse as **Editar roteiro**, prefilled, scrolled under the sticky bar and focused
  on Descrição; the edge goes solid accent (the stop already exists). Quiet "Cancelar" beside
  Salvar. Saves where the item lives: the `destinos/{slug}/roteiro/{id}` doc, or position
  `indice` of `destinos/{docId}.roteiro` in a transaction (only data/horario/tipo/titulo
  change). Toast "Roteiro atualizado · X".
- **Novo roteiro** (`NovoRegistro.tsx` + `.module.css`, shared collapse; top of the itinerary card): a full-width 44px
  collapse button (`aria-expanded`/`aria-controls`) drawn as an **unlit station** — dashed
  `--border-3` edge, 2rem dashed chip with a "+" that turns "−" when open, rotating `▸`
  caret; hover lights the edge/chip (`--accent-border`). Open, the Forms pattern sits in the
  same dashed edge (Dia select when the stay has >1 day · Horário mono `type="time"` · Tipo
  select with the kind glyph inside · Descrição wide · lit "Salvar"). Saving closes it,
  returns focus to the toggle and raises the itinerary toast "Roteiro incluído · Jantar,
  qua 30/12 18:30". Items live in `destinos/{slug}/roteiro` (Firestore, open create like
  `financeiro`) and merge into the day list in real time. Under 30rem: Dia + Horário share
  a row, Tipo/Descrição/Salvar go full width. Hidden without Firebase.
- **Warning** (`WarningNotice.module.css`): warn-dim bg, warn border with 3px left edge.
- **Empty / status / 404**: centered panel, surface-1/inset, dashed or solid border-1,
  `--text-2/3`, mono for status text, topped by an **unlit station** (0.9rem circle, 2px
  dashed `--border-3`). The 404's way back is a lit pill link (accent-dim, 44px).
- **Loading skeleton** (`ExchangeSection`): silhouette of the loaded layout — surface-2
  blocks with border-2 that pulse (opacity, off under reduced motion) for pills/headline,
  and an inset dashed panel with the chart's exact aspect ratio holding the mono status
  text. Never a big empty block.
- **Financeiro** (`FinanceSection.module.css`, home): reading order acerto → couples →
  Novo gasto → Lançamentos. **Acerto** = inset card with a rail per transfer: "DEVE" couple
  at an **unlit** dashed station → track (gradient `--border-3` → `--accent-border`) with the
  amount in mono `--accent-strong` → **lit** station of the "RECEBE" couple; "Contas zeradas"
  lights both stations. Visual `aria-hidden`, `.sr-only` keeps "X deve R$ … a Y". Under 30rem
  the names sit on top, the track gets its own row. **Couples**: grid `name | bar | pago |
  saldo`; the bar is the currency-bar language (dashed unlit track, lit fill = paid, scaled to
  the largest) with a 2px `--text-1` tick at the equal share; saldo "+R$" `--accent-strong`,
  "−R$" `--text-2`. Total line mono `--text-3` (values `--text-2`) with the same tick as a
  legend. Sub-blocks use a quiet `h3` (0.78rem 600 `--text-2`). **Lançamentos** = one inset
  statement list with `--border-2` row rules: mono date over time | description over couple |
  mono amount | Excluir (row action); under 30rem the amount drops under the couple.
- **Forms** (`FinanceSection`): label above field (0.78rem `--text-2`); inputs/selects
  inset bg, border-1, r-1, **min-height 2.75rem**; hover border-3, focus accent ring +
  accent border. Fields flow in a wrapping row, the submit is a lit pill (accent-dim +
  accent-border), full-width under 30rem. Inline errors use the Warning look (warn-dim,
  3px left edge) on their own line below the button, `role="alert"`.
- **Row action** (e.g. Excluir): transparent 44×44 min target, `--text-3`; hover turns
  `--warn` with `--warn-border` (destructive = the amber warn, never a new red).

## Interaction rules

- **Focus**: one accent ring everywhere (`index.css`): links, buttons, `[tabindex]`, summary
  → 2px `--accent` outline, offset 2px, r-1; inputs/selects/textareas → offset 1px. Only
  `:focus-visible`. If a container clips overflow, move the ring inside (negative offset).
- **Tap targets**: ≥44px (2.75rem) on mobile for every interactive element — use
  `min-height`, or padding + negative margin when the visual must stay small.
- Motion: only short (0.15–0.18s) color/border/transform transitions; every one is
  disabled under `prefers-reduced-motion`.

## Responsive rules

- `body { overflow-x: hidden }`; `img,svg { max-width: 100% }`. Verified usable at 375px
  (E2E-011: no horizontal scroll). Grids collapse to one column; rows use `flex-wrap`.
- Section padding drops from `--sp-5` to `--sp-4` under 30rem.

## Guardrails when editing

- Keep test-queried DOM stable: timeline `<Link>` text (city + short dates "15/12 – 17/12" +
  nights), "EUR: comprado" sentences (sr-only), countdown lead "Faltam N dias", single `h1` per
  page, literal strings "comprado(s)"/"pendente(s)", alert messages, StayNav
  "Anterior"/"Próximo", NotFound "…home" link. Verify with `npm run test` + `npm run build`.
- One accent only. If you reach for a second hue, reconsider — express difference with the
  lit/unlit + surface/border system instead.
