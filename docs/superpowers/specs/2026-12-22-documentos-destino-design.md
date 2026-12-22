# Documentos por destino — design

Data: 2026-12-22
Branch: `feat/documentos-destino` (a partir de `origin/main`)

## Objetivo

Cada destino ganha, no fim da página, a seção **Documentos**. Ela guarda passagens,
hospedagens, ingressos e outros arquivos da parada. Quem tem e-mail autorizado pode
anexar um arquivo escolhendo o tipo. O arquivo vai para a pasta compartilhada do Google
Drive, e o registro (nome, tipo, ID no Drive) vai para o Firestore. Cada anexo tem os
botões **Visualizar** e **Baixar**.

## Decisões tomadas

| Tema | Decisão |
|---|---|
| Quem anexa | Só quem entra com uma conta Google cuja lista de e-mails autorizados inclui o e-mail (Firebase Auth) |
| Quem visualiza e baixa | Só os autorizados. Visitantes não veem nomes de arquivo |
| Lista de autorizados | Documento `config/autorizados` no Firestore, editado pelo Console |
| Ações sobre um anexo | Só incluir, visualizar e baixar. Excluir e renomear são feitos à mão no Console e no Drive |
| Onde ficam os registros | Subcoleção `destinos/{slug}/anexos`, não um campo do documento do destino (ver "Modelo") |
| Identificação do arquivo | O ID do Drive. O nome é usado como nome do arquivo baixado |
| Token do Drive | Google Identity Services (token client), separado do login do Firebase |
| Escopos do Drive | `drive` (revisado em 2026-12-22: `drive.file` não enxerga a pasta compartilhada criada fora do app; o upload voltava 404) |
| Pasta | Todos os arquivos ficam direto na pasta compartilhada, sem subpastas |
| Seção para visitantes | Sempre visível, em estado bloqueado, com o botão "Entrar com Google" |

## Modelo no Firestore

```
destinos/{slug}/anexos/{anexoId}     anexoId gerado pelo Firestore (addDoc)
  nome:      string      nome original do arquivo, ex.: "[Hotel]Budapest.pdf"
  tipo:      "Passagem" | "Hospedagem" | "Ingressos" | "Outros"
  driveId:   string      ID do arquivo no Google Drive
  enviadoEm: timestamp   serverTimestamp() — a regra exige request.time

config/autorizados
  emails: string[]       e-mails em minúsculas
```

**Por que uma subcoleção e não uma lista no documento do destino:** a coleção `destinos`
tem leitura pública (`allow read: if true`), e as regras do Firestore protegem
documentos inteiros, não campos. Uma lista `anexos` dentro do destino exporia os nomes
dos arquivos pela API a qualquer visitante. Além disso, o script `viagem:backup` a
copiaria para o `public/viagem.json`. A subcoleção tem regra de leitura própria, e o
`ouvirViagem` e o `viagem:backup` não leem subcoleções, então o roteiro público e o
backup não mudam.

**Chave do destino:** usa o `slug` da parada (o mesmo da URL `/destino/:slug`, vindo de
`stay.slug`). Os documentos de `destinos` usam o mesmo algoritmo de id, mas a página não
conhece o id do documento depois do `montarViagem`. O Firestore aceita uma subcoleção
mesmo quando o documento pai com aquele id não existe. Se o slug de uma parada mudar, os
anexos dela deixam de aparecer até o slug voltar. Isso é aceitável, porque os slugs são
estáveis.

## Regras do Firestore

Entram antes da regra coringa final, que continua negando todo o resto:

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

`config/autorizados` não tem regra própria e cai na regra coringa (sem leitura nem
gravação pelo cliente). O `get()` dentro das regras não depende das regras de leitura.

A regra existente `match /destinos/{doc}` não cobre subcoleções, então a leitura pública
dos destinos continua sem alcançar os anexos.

## Configuração

Variáveis novas no `.env` e no Netlify:

```
VITE_GOOGLE_CLIENT_ID=<OAuth Client ID do tipo "Aplicativo da Web">
VITE_DRIVE_PASTA_ID=1GvbsLXebT1FMxHNgb1GuRTwllSEMttmT
```

Sem essas duas variáveis, ou sem o Firebase configurado, a seção mostra um Warning
"Documentos não configurados…", no mesmo padrão do Financeiro.

### Passos manuais (uma vez)

1. Firebase Console → Authentication: ativar o provedor **Google** e incluir o domínio do
   Netlify em "Domínios autorizados".
2. Google Cloud Console, no mesmo projeto: ativar a **Google Drive API**.
3. Tela de consentimento OAuth: modo **Teste**, com o escopo `drive`,
   e cada e-mail autorizado cadastrado como usuário de teste. O Google
   mostra o aviso "app não verificado" uma vez por pessoa.
4. Credenciais → OAuth Client ID "Aplicativo da Web": origens JavaScript
   `http://localhost:5173` e a URL do Netlify. Copiar o ID para `VITE_GOOGLE_CLIENT_ID`.
5. Firestore: criar `config/autorizados` com `emails: [...]`.
6. Publicar o novo `firestore.rules`.
7. Cada autorizado precisa de permissão de **edição** na pasta do Drive.

## Módulos

Todos em `src/data/`, cada um com uma responsabilidade:

### `firebase.ts` (alterado)
Passa a exportar também o `app` (ou `null`), para o `auth.ts` usar a mesma instância.

### `auth.ts` (novo)
```ts
export interface Usuario { email: string }
export function ouvirUsuario(cb: (u: Usuario | null) => void): () => void
export function entrar(): Promise<void>   // signInWithPopup(GoogleAuthProvider)
export function sair(): Promise<void>     // signOut + descarta o token do Drive
```

### `driveConfig.ts` (novo)
Lê `VITE_GOOGLE_CLIENT_ID` e `VITE_DRIVE_PASTA_ID` (`lerDriveConfig(env)`, no mesmo
padrão do `lerConfig` do Firebase) e exporta `documentosConfigurado()`, que é verdadeiro
quando o Firebase e as duas variáveis existem.

### `googleToken.ts` (novo)
```ts
export function obterToken(): Promise<string>
export function tokenValido(): boolean
export function prepararToken(): void          // pré-carrega o script do GIS
export function descartarToken(): void         // após um 401
export function definirDicaDeLogin(email?: string): void
export function esquecerToken(): void          // ao sair
```

### `drive.ts` (novo)
```ts
export const LIMITE_BYTES = 25 * 1024 * 1024;
export function enviarArquivo(arquivo: File, deps?: DriveDeps): Promise<{ driveId: string }>
export function baixarArquivo(driveId: string, deps?: DriveDeps): Promise<Blob>
```
- `obterToken` (em `googleToken.ts`) carrega o script `https://accounts.google.com/gsi/client` uma vez, cria o
  token client com `VITE_GOOGLE_CLIENT_ID` e o escopo `drive`, e guarda o token em memória
  até 60 s antes de expirar. Sempre usa `prompt: ""` e `login_hint` com o e-mail do
  Firebase: o Google só mostra o consentimento (e o aviso de app não verificado) quando
  ainda falta concedê-lo. Forçar `prompt: "consent"` mostrava o aviso a cada recarga.
- `enviarArquivo` recusa arquivos acima do `LIMITE_BYTES` sem chamar a rede. O *upload
  resumable* é feito em duas requisições:
  1. `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id`
     com o corpo `{ name, parents: [VITE_DRIVE_PASTA_ID], mimeType }`; a resposta traz o
     header `Location`.
  2. `PUT` no `Location` com o conteúdo do arquivo; a resposta traz `{ id }`.
- `baixarArquivo` faz `GET https://www.googleapis.com/drive/v3/files/{id}?alt=media&supportsAllDrives=true`.
- Toda chamada leva `Authorization: Bearer <token>`. Se a resposta for 401, o token em
  cache é descartado e a chamada é repetida uma única vez com um token novo. Qualquer
  outro erro vira `Error` com o status.
- `fetch`, token e pasta entram pelo parâmetro opcional `deps`, para os testes.

### `anexos.ts` (novo)
```ts
export type TipoAnexo = "Passagem" | "Hospedagem" | "Ingressos" | "Outros";
export const TIPOS_ANEXO: TipoAnexo[];
export interface Anexo { id: string; nome: string; tipo: TipoAnexo; driveId: string }
export function ouvirAnexos(
  slug: string,
  onDados: (anexos: Anexo[]) => void,
  onErro: (erro: Error & { code?: string }) => void,
): () => void
export function registrarAnexo(slug: string, dados: Omit<Anexo, "id">): Promise<void>
```
- `ouvirAnexos` assina `destinos/{slug}/anexos` com `orderBy("enviadoEm")`. Registros com
  tipo fora da lista aparecem como "Outros".
- `registrarAnexo` usa `addDoc` com `enviadoEm: serverTimestamp()`.

## Fluxos

### Acesso
1. `ouvirUsuario` informa se há usuário logado.
2. Com usuário, a seção chama `ouvirAnexos`. Um erro `permission-denied` significa
   "logado, mas não autorizado". O cliente nunca lê `config/autorizados`.

### Envio
1. A pessoa escolhe o tipo e o arquivo e clica em "Anexar".
2. `enviarArquivo` envia o arquivo ao Drive.
3. `registrarAnexo(slug, { nome: arquivo.name, tipo, driveId })` grava o registro, e a
   lista se atualiza pelo onSnapshot.
4. Erros:
   - arquivo grande demais: "O arquivo passa de 25 MB." (nada é enviado);
   - falha no passo 2: "Não foi possível enviar o arquivo ao Drive." (nada é gravado);
   - falha no passo 3: "O arquivo foi para o Drive, mas não foi registrado. Avise quem
     cuida do banco." (o arquivo fica órfão no Drive).

   Não há nova tentativa automática. Depois de um envio bem-sucedido o formulário é
   limpo.

### Visualizar
0. O GIS também usa uma janela para entregar o token, e o navegador libera só uma janela
   por toque. Por isso, se `tokenValido()` for falso, o toque apenas renova o acesso
   (`obterToken()`) e mostra "Acesso ao Drive liberado. Toque em Visualizar de novo.".
   Com um token válido, segue para o passo 1.
1. No clique, de forma síncrona, abre `window.open("", "_blank")`. O Safari do iPhone
   bloqueia janelas abertas depois de um `await`.
2. `baixarArquivo(driveId)` busca o arquivo, e a aba aberta recebe
   `URL.createObjectURL(blob)` em `location.href`.
3. Se falhar, a aba é fechada e aparece "Não foi possível abrir o documento.". O object
   URL é revogado depois de 60 s.

### Baixar
1. `baixarArquivo(driveId)` busca o arquivo; depois o código cria um
   `<a href={objectURL} download={nome}>`, clica nele de forma programática e remove o
   link.
2. Se falhar, aparece "Não foi possível baixar o documento.".

## Interface

Segue `.interface-design/system.md` (escuro, um único acento âmbar, aceso/apagado, data
rows, formulários do Financeiro). O componente novo é
`src/components/destination/DocumentsSection.tsx` + `.module.css`. Ele é renderizado
no fim da `DestinationPage`, depois de `ItineraryByDay` e antes do `WarningNotice` da
parada, recebendo `slug={stay.slug}`. Ela é dividida em `DocumentForm.tsx` e
`DocumentList.tsx`, que compartilham `DocumentsSection.module.css`. Nos testes, os
módulos de dados são substituídos com `vi.mock`, como no `FinanceSection.test.tsx`.

`<section><h2>Documentos</h2>…` aparece sempre, e o conteúdo depende do estado:

| Estado | Conteúdo |
|---|---|
| Não configurado | Warning "Documentos não configurados: defina VITE_GOOGLE_CLIENT_ID e VITE_DRIVE_PASTA_ID." |
| Carregando o usuário | Nada além do título |
| Não logado | Painel de estação apagada (círculo tracejado de 0,9rem), "Entre com sua conta Google para ver os documentos." e pílula acesa "Entrar com Google" (44px) |
| Logado sem autorização | "Esta conta não tem acesso aos documentos." + e-mail em mono `--text-3` + ação "Sair" |
| Autorizado | Lista, formulário e rodapé discreto: e-mail em mono `--text-3` + "Sair" |

**Lista**: `<ul>` de data rows (`--surface-inset`, border-1, r-1). Cada linha é uma grade
`glifo | nome | tipo | ações`, que abaixo de 30rem quebra em duas linhas com as ações à
direita.
- Glifo num chip redondo neutro de 1,5rem (`--text-3`, 1px sólido `--border-3`):
  Passagem → `route`, Ingressos → `ticket`, Hospedagem → `bed` (novo), Outros → `doc`
  (novo). Os glifos novos usam o mesmo traço em `glyphs.tsx` (16×16, 1,5 de espessura,
  `currentColor`, `aria-hidden`). O mapeamento fica em `anexoGlyph(tipo)`.
- O nome fica em `--text-1`, com quebra (`overflow-wrap: anywhere`).
- O tipo fica numa pílula mono 0,72rem neutra (`--text-3`, borda sólida `--border-1`).
  Ela não usa o estado aceso, porque aceso significa "comprado".
- **Visualizar** e **Baixar** são botões de ícone com 44px de alvo. Ficam apagados por
  padrão e acendem no hover e no foco (accent-dim, accent-border, glow), como o sino.
  `aria-label` "Visualizar {nome}" / "Baixar {nome}". Enquanto trabalham ficam com
  `aria-busy="true"`, desabilitados e com o ícone pulsando (sem animação em
  reduced-motion). Os glifos novos são `eye` e `download`.
- Lista vazia: "Nenhum documento anexado." em `--text-3`.
- Erros de visualizar e baixar: Warning com `role="alert"` abaixo da lista.

**Formulário** (padrão Forms do Financeiro): uma linha que quebra, com
- "Tipo": `select` com a opção vazia "Escolha…" e os quatro tipos, obrigatório;
- "Arquivo": `input type="file"` com `accept=".pdf,image/*"`, obrigatório;
- botão de pílula acesa "Anexar", que vira "Enviando…" e fica desabilitado durante o
  envio, ocupando a largura toda abaixo de 30rem;
- erros em Warning com `role="alert"` abaixo do botão.

Depois da implementação, registrar no `system.md` o padrão "Documents section" e os
glifos `bed`, `doc`, `eye` e `download`.

## Testes

Vitest, sem rede:

- **`drive.test.ts`** (fetch e token injetados)
  - envio: POST de início com o corpo `{ name, parents, mimeType }`, `supportsAllDrives`,
    Bearer; depois PUT no `Location`; devolve `driveId`;
  - arquivo acima de 25 MB rejeitado sem chamar `fetch`;
  - 401 → renova o token e repete uma vez; um segundo 401 → erro;
  - 403/500 → erro com o status;
  - `baixarArquivo` → GET `alt=media` e devolve o blob.
- **`anexos.test.ts`**: o tipo desconhecido vira "Outros".
- **`DocumentsSection.test.tsx`** (dependências simuladas)
  - não configurado mostra o Warning;
  - não logado mostra "Entrar com Google", que chama `entrar`;
  - `permission-denied` mostra "não tem acesso" e "Sair";
  - autorizado lista nome, tipo e os botões com `aria-label`;
  - lista vazia mostra a mensagem;
  - "Anexar" sem tipo ou sem arquivo não envia;
  - envio bem-sucedido chama `enviarArquivo` e depois `registrarAnexo` com nome, tipo e
    `driveId`, e limpa o formulário;
  - falha no Drive mostra o alerta e não chama `registrarAnexo`;
  - falha no registro mostra o alerta do arquivo órfão;
  - visualizar chama `window.open` antes de `baixarArquivo` e depois atribui o object
    URL;
  - baixar cria o link com `download` igual ao nome.
- `DestinationPage.test.tsx` continua passando, com a seção em estado "não configurado"
  ou com o módulo simulado.

**Sem teste automatizado:** as regras do Firestore, que exigiriam o emulador com Java,
e o E2E, porque o login do Google não roda no Playwright. Checklist manual no Rules
Playground:
1. leitura de `destinos/praga/anexos/x` sem login → negada;
2. leitura com e-mail fora da lista → negada; com e-mail da lista → permitida;
3. create com os 4 campos válidos e `enviadoEm == request.time` → permitido;
4. create com tipo "Foto", com campo extra ou sem `driveId` → negado;
5. update e delete → negados;
6. leitura de `config/autorizados` → negada; leitura de `destinos/praga` sem login →
   continua permitida.

Verificação final: `npm run test` e `npm run build`. Depois, um teste manual de ponta a
ponta (entrar, anexar um PDF, visualizar e baixar), no desktop e no iPhone.

## Fora do escopo

- Excluir, renomear ou trocar o tipo de um anexo pelo site.
- Importar os PDFs que já estão em `docs/` ou no Drive.
- Subpastas por destino no Drive.
- Anexos em `generalItems` ou em itens específicos (hospedagem, translado).
