# Seção Financeiro na home — design

**Data:** 2026-12-21
**Status:** aprovado em brainstorming, pronto para plano de implementação

## Problema

A viagem é feita por dois casais. Muitas compras (passagens, hospedagem, tours) foram
pagas por um casal no valor cheio, para os quatro. Hoje não há como registrar quem pagou
o quê nem saber quanto um casal deve ao outro.

## Objetivo

Uma seção **Financeiro** na home onde qualquer pessoa da viagem inclui um gasto (casal,
valor em reais, descrição), vê a lista de lançamentos, exclui lançamentos feitos por
engano e vê o acerto: quanto cada casal pagou e quem deve quanto a quem. Inclusões e
exclusões aparecem em tempo real nos aparelhos de todos.

Exemplo: o casal A pagou R$ 2.000 de passagens e o casal B pagou R$ 1.000 de
hospedagem. O total é R$ 3.000 e a parte de cada casal é R$ 1.500, então **o casal B deve
R$ 500 ao casal A**.

## Fora de escopo

- Gastos em outras moedas. Só BRL; quem pagou em euro converte antes de lançar.
- Edição de lançamento (exclui e inclui de novo).
- Divisão desigual (um gasto que é só de um casal, ou proporções diferentes de 50/50).
- Registro de pagamentos de acerto ("B pagou os 500 a A").
- Autenticação ou código de acesso.
- Funcionamento offline.

## Decisão de armazenamento

O site é estático no GitHub Pages, sem backend (ADR-002), e o navegador não consegue
gravar no `public/viagem.json` publicado. Para ter tempo real entre os dois casais, os
gastos ficam no **Firebase Firestore**, acessado direto do navegador com o SDK web.

Por que o Firestore:
- tem tempo real nativo (`onSnapshot`);
- o plano gratuito sobra para o volume da viagem;
- **não pausa o projeto por inatividade**.

O Supabase foi descartado porque o plano gratuito pausa após 7 dias sem uso.

Consequências:
- O `public/viagem.json` **não muda** e continua só leitura. O financeiro não fica nele.
- A hospedagem continua no GitHub Pages; não há backend próprio.
- Registrar a exceção à ADR-002 numa nova `ADR-007` em `.compozy/tasks/eurotrip-app/adrs/`:
  dados de escrita compartilhados ficam num banco gerenciado acessado pelo cliente, e o
  resto continua estático.

## Modelo de dados

Coleção `financeiro` no Firestore, um documento por lançamento (id gerado pelo Firestore):

| Campo       | Tipo                  | Regra                                   |
|-------------|-----------------------|-----------------------------------------|
| `casal`     | string                | 1 a 40 caracteres, sem espaços nas pontas |
| `valor`     | number                | maior que 0 e até 1.000.000, em BRL     |
| `descricao` | string                | 1 a 120 caracteres                      |
| `criadoEm`  | timestamp             | `serverTimestamp()` na inclusão         |

Os nomes dos casais não ficam configurados em lugar nenhum. A lista de casais é o
conjunto de valores distintos de `casal` já lançados.

## Regra do acerto

Função pura `calcularAcerto(gastos)` em `src/data/acerto.ts`:

1. Agrupa por `casal` e soma `valor`, obtendo o total pago por casal.
2. `totalGeral` é a soma de tudo, e `parte` é `totalGeral / número de casais distintos`.
3. `saldo` de cada casal é `pago − parte`. Positivo significa que tem a receber;
   negativo significa que deve.
4. Gera as transferências: quem tem saldo negativo paga a quem tem saldo positivo.
   O algoritmo é guloso, casando o maior devedor com o maior credor até zerar. Com
   2 casais, sai no máximo uma transferência.
5. Todos os cálculos são em centavos inteiros, para não haver erro de ponto flutuante.
   O resultado é exibido em reais.

Saída:

```ts
type Acerto = {
  totalGeral: number;
  parte: number;
  porCasal: { casal: string; pago: number; saldo: number }[];
  transferencias: { de: string; para: string; valor: number }[];
};
```

Lista vazia ou um só casal resulta em nenhuma transferência.

## Componentes e arquivos

- `src/data/firebase.ts`: inicializa o app e o Firestore com as variáveis
  `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
  `VITE_FIREBASE_APP_ID`. Se faltar alguma, exporta `db = null` e a seção mostra que o
  financeiro não está configurado.
- `src/data/financeiro.ts`: é o único módulo que conhece o Firebase.
  - `ouvirGastos(onDados, onErro): () => void` assina a coleção ordenada por `criadoEm`
    decrescente e devolve a função de cancelar a assinatura.
  - `incluirGasto({ casal, valor, descricao }): Promise<void>`
  - `excluirGasto(id): Promise<void>`
- `src/data/acerto.ts`: `calcularAcerto`, sem dependências.
- `src/components/home/FinanceSection.tsx` + `.module.css`: a seção na home, inserida em
  `HomePage.tsx` entre `ExchangeSection` e `ConsolidatedChecklist`.
- `firestore.rules`: regras versionadas no repositório.
- Dependência nova: `firebase`, importando só `firebase/app` e `firebase/firestore`.

## Interface

Título da seção: **Financeiro**. Segue o sistema visual de `.interface-design/system.md`.

1. **Resumo do acerto**
   - um card por casal com o total pago;
   - o total geral e a parte de cada casal;
   - uma linha de destaque com a transferência, por exemplo "Casal B deve R$ 500,00 a
     Casal A". Sem transferência, aparece "Contas zeradas".
2. **Formulário de inclusão**
   - **Casal**: select com os casais já lançados mais a opção "+ novo casal", que mostra
     um campo de texto. Sem nenhum lançamento, aparece direto o campo de texto. O select
     evita que um erro de digitação crie um casal a mais.
   - **Valor (R$)**: campo numérico, aceita vírgula decimal.
   - **Descrição**: texto curto.
   - **Botão "Incluir"**: valida valor > 0, descrição e casal preenchidos, e fica
     desabilitado enquanto grava. Ao terminar, limpa valor e descrição e mantém o casal
     selecionado. Se der erro, mostra a mensagem e mantém o que foi digitado.
3. **Lista de lançamentos**, do mais recente para o mais antigo: descrição, casal, valor e
   data/hora. Cada item tem um botão "Excluir" que pede confirmação (`window.confirm`).

O tempo real vem da assinatura `onSnapshot`: inclusões e exclusões feitas em qualquer
aparelho atualizam resumo e lista sem recarregar a página.

Estados da seção:
- **Carregando**: "Carregando gastos…".
- **Não configurado** (`db = null`) ou **falha de conexão**: `WarningNotice` dentro da
  seção. O resto da home não é afetado.
- **Vazio**: "Nenhum gasto lançado ainda." com o formulário visível.

## Segurança

Não há autenticação, por decisão do usuário. As regras do Firestore liberam leitura e
gravação na coleção `financeiro`, mas validam o formato:

- **create**: exige exatamente os campos `casal`, `valor`, `descricao`, `criadoEm`, com os
  tipos e limites da tabela acima, e `criadoEm == request.time`;
- **delete**: liberado;
- **update**: negado;
- **outras coleções**: negadas.

Risco aceito: quem descobrir a URL do site pode incluir ou excluir lançamentos. A config
do Firebase é pública por natureza; a proteção está nas regras, não em esconder a config.

## Testes

- `src/data/acerto.test.ts` cobre:
  - lista vazia;
  - um casal só;
  - o exemplo 2000/1000 resultando em B deve 500 a A;
  - contas zeradas;
  - três casais;
  - centavos (ex.: 3 casais com total R$ 100,00).
- `src/components/home/FinanceSection.test.tsx`, com `../../data/financeiro` mockado,
  cobre:
  - o resumo e a lista são renderizados a partir dos dados emitidos;
  - incluir chama `incluirGasto` com os valores corretos (vírgula decimal convertida);
  - a validação bloqueia valor 0 ou vazio e descrição vazia;
  - "+ novo casal" mostra o campo de texto;
  - excluir chama `excluirGasto` só se `confirm` retornar true;
  - falha em `incluirGasto` mantém o formulário preenchido e mostra o erro;
  - `onErro` mostra o aviso.
- `HomePage.test.tsx` e o e2e do Playwright continuam passando sem Firebase configurado:
  a seção cai no estado "não configurado".

## Configuração (passos manuais, documentados no README)

1. Criar o projeto no Firebase Console, adicionar um app web e ativar o Firestore em
   modo produção.
2. Publicar as regras de `firestore.rules`, colando no console ou com
   `firebase deploy --only firestore:rules`.
3. Criar o `.env.local` com as quatro variáveis `VITE_FIREBASE_*`. O arquivo já é
   ignorado pelo padrão `*.local` do Vite; confirmar no `.gitignore`.
4. Adicionar as mesmas variáveis como secrets do repositório e repassá-las no passo
   `npm run build` de `.github/workflows/deploy.yml`.

## Questões em aberto

Nenhuma. Todas as decisões foram tomadas no brainstorming de 21/12/2026: sem código de
acesso, nomes dos casais digitados na inclusão, exclusão permitida e só BRL.
