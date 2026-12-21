# Viagem no Firestore — design

Data: 2026-12-21
Branch: `feat/viagem-firestore` (criado a partir de `feat/financeiro-home`, que já traz `src/data/firebase.ts`)

## Objetivo

O Firestore passa a ser a fonte da viagem. O site lê do banco em tempo real, em vez de
ler o `public/viagem.json`. A viagem é editada no Console do Firebase. O
`viagem.json` vira backup, regerado a partir do banco por um script.

O Financeiro não muda.

## Decisões tomadas

| Tema | Decisão |
|---|---|
| Papel do banco | Fonte da verdade, lida em tempo real pelo site (opção A) |
| Edição | Pelo Console do Firebase; o site não grava a viagem |
| `viagem.json` | Carga inicial uma vez; depois é backup gerado do banco e serve de reserva quando o banco falha (opção 3) |
| Modelo | Um documento por parada, mais um documento `viagem/info` (opção 1) |
| Testes | Nenhum teste automatizado novo nesta entrega; os testes existentes continuam passando |

## Modelo no Firestore

```
viagem/info
  title: string
  origin: string
  generalItems: [ { kind, title, status, value, currency } ]

destinos/{id}          id legível: berlin-1, praga, viena, budapeste, cracovia, berlin-2
  ordem: number        1, 2, 3… (ordem do arquivo; o Firestore não guarda ordem de inserção)
  name, label?, slug?, inicioData, fimData
  coordenadas: { lat, lon }
  hospedagens: [ … ]   mesmos campos do JSON atual
  translados:  [ … ]
  roteiro:     [ … ]
```

Os campos dentro de cada documento são exatamente os do `viagem.json`. O schema zod em
`src/data/schema.ts` descarta chaves desconhecidas, então `ordem` não interfere na
validação.

O id do destino vem do `slug` explícito, se houver, ou do nome em minúsculas e sem
acento. Quando o nome se repete, o id recebe o sufixo `-1`, `-2`, na ordem do arquivo.

## Leitura no site

### Separação em `trip.ts`

`loadTrip(url)` faz hoje duas coisas: busca o arquivo e interpreta o conteúdo. A segunda
parte passa para uma função exportada:

```ts
export function interpretarViagem(bruto: unknown): LoadResult
```

Ela recebe o objeto já parseado e aplica as regras que já existem: nulo ou lista vazia
dão viagem vazia, uma lista dá dado inválido, depois vêm `RawTripSchema.safeParse` e
`normalize`. `loadTrip` passa a ser fetch, `JSON.parse` e `interpretarViagem`, sem mudar
o comportamento.

### Novo `src/data/viagemRemota.ts`

```ts
export function montarViagem(info: InfoDoc | undefined, destinos: DestinoDoc[]): unknown
export function separarViagem(json: RawViagemJson): { info: InfoDoc; destinos: { id: string; dados: DestinoDoc }[] }
export function ouvirViagem(
  onDados: (bruto: unknown | null) => void,   // null = banco vazio
  onErro: (erro: Error) => void,
): () => void
```

- `montarViagem` ordena os destinos por `ordem`, retira `ordem` e devolve o objeto no
  formato do `viagem.json`.
- `separarViagem` faz o caminho inverso, para a importação.
- `ouvirViagem` assina, com `onSnapshot`, o `viagem/info` e a coleção `destinos`
  ordenada por `ordem`. Quando os dois já responderam pelo menos uma vez, chama
  `onDados(montarViagem(...))`, e chama de novo a cada mudança. Se não houver `info`
  nem destinos, chama `onDados(null)`. Devolve uma função que cancela as duas
  assinaturas.
- Usa o `db` de `src/data/firebase.ts`. Com `db` nulo, o Firebase está sem
  configuração.

### `TripProvider`

O provider deixa de carregar uma vez e passa a assinar:

1. Se o Firebase não estiver configurado, segue o fluxo de hoje (`loadTrip()`) e não
   mostra aviso. Testes e e2e continuam nesse caminho.
2. Se estiver configurado, carrega `viagemRemota` por `import()` dinâmico. O Firebase
   fica fora do pacote principal, como na seção Financeiro.
3. Cada `onDados(bruto)` gera `interpretarViagem(bruto)`, e o resultado vai para o
   contexto. A página atualiza sem recarregar.
4. Reservas:
   - Erro antes do primeiro dado, ou banco vazio: chama `loadTrip()` uma vez e mostra o
     aviso **"Exibindo cópia local da viagem."**
   - Erro depois de já ter dados: mantém o último resultado e mostra o aviso **"Sem
     conexão com o banco; dados podem estar desatualizados."**
5. O aviso aparece como uma faixa discreta acima do conteúdo (`role="status"`).

`useTrip()` continua devolvendo `LoadResult`. Nenhuma página nem componente consumidor
muda.

## Segurança (`firestore.rules`)

Os blocos abaixo entram antes do bloco catch-all, que nega tudo:

```
match /viagem/{doc}   { allow read: if true; allow write: if false; }
match /destinos/{doc} { allow read: if true; allow write: if false; }
```

O Console do Firebase e o Admin SDK não passam pelas regras, então a edição continua
possível por eles.

## Scripts (Node, Admin SDK)

Dependência de desenvolvimento: `firebase-admin`. A credencial é uma chave de conta de
serviço:

- O caminho vem da variável `FIREBASE_SERVICE_ACCOUNT`; o padrão é
  `./firebase-admin.local.json`. Esse nome entra explicitamente no `.gitignore`, porque
  a regra `*.local` existente não o cobre.
- Os scripts ficam em `scripts/` e rodam com `node`, em TypeScript via `tsx` (devDependency).

| Comando | O que faz |
|---|---|
| `npm run viagem:importar` | Lê `public/viagem.json`, aplica `separarViagem` e grava `viagem/info` e `destinos/*` num lote. Se o banco já tiver dados, recusa, a menos que receba `--forcar`; nesse caso apaga os destinos que não estão no arquivo. |
| `npm run viagem:backup` | Lê o banco, aplica `montarViagem` e regrava `public/viagem.json` com indentação de 2 espaços. Você confere o diff e commita. |

## Correção de dados antes da carga

As coordenadas de quatro paradas estão trocadas no `viagem.json` e serão corrigidas
antes da importação:

| Parada | Hoje (errado) | Correto |
|---|---|---|
| Praga | 50.0647, 19.945 | 50.0755, 14.4378 |
| Viena | 47.4979, 19.0402 | 48.2082, 16.3738 |
| Budapeste | 48.2082, 16.3738 | 47.4979, 19.0402 |
| Cracovia | 50.0755, 14.4378 | 50.0647, 19.945 |

## Documentação

- README: nova seção sobre a viagem no banco. Cobre publicar as regras novas, gerar a
  chave de conta de serviço, rodar `viagem:importar` uma vez, editar no Console e rodar
  `viagem:backup` antes de commitar.
- ADR-007: complemento dizendo que a viagem também está no Firestore, com o
  `viagem.json` como reserva.

## Verificação manual

1. Rodar `npm run viagem:importar` e conferir no Console os 6 destinos e o `info`.
2. Abrir o site em duas abas, editar um título do roteiro no Console e ver a mudança nas
   duas sem recarregar.
3. Rodar `npm run viagem:backup` e ver que o `git diff` mostra só o que foi editado.
4. Esvaziar as variáveis `VITE_FIREBASE_*` e confirmar que o site lê do arquivo, sem
   aviso.

## Fora do escopo

- Edição da viagem dentro do site (opção B).
- Testes automatizados novos.
- Mudanças no Financeiro.

## Questões em aberto

1. **Ordem quando você adiciona uma parada pelo Console.** É preciso preencher `ordem`
   à mão. O site já ordena as paradas por data de início, então `ordem` só desempata.
   Basta isso, ou vale tirar `ordem` e usar só a data?
2. **Backup automático.** Hoje o `viagem:backup` é manual. Vale um passo no deploy que
   gere o backup a cada publicação? Isso exigiria a chave de serviço como secret do
   GitHub.
