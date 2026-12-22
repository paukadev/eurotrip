# Eurotrip 2026/2027

App pessoal para acompanhar o roteiro da viagem (Berlin →
Cracóvia → Budapeste → Viena → Bratislava → Viena → Praga → Berlin). Site
estático, sem backend: os dados vêm de um único arquivo `public/viagem.json`
lido em tempo de execução. A exceção é a seção Financeiro, que grava os gastos
dos casais no Firebase Firestore (ADR-007).

## Rodando localmente

```bash
npm install
npm run dev
```

## Testes

```bash
npm run test        # Vitest (unit/integration)
npm run test:e2e    # Playwright (builda + serve a produção e testa por cima)
```

## Build de produção

```bash
npm run build
```

Gera `dist/` — HTML/CSS/JS/`viagem.json` estáticos, publicáveis em qualquer
host estático (sem servidor/API).

## Editando os dados da viagem

Edite `public/viagem.json` à mão. O formato é validado por
`src/data/schema.ts`/`src/data/trip.ts` ao carregar a página:

- Campos de topo (`title`, `origin`, `generalItems`) em inglês.
- Cada estadia vive em `destinos[]`; campos de estadia (`name`, `inicioData`,
  `fimData`, `coordenadas`, `hospedagens`, `translados`, `roteiro`) em
  português.
- `name` é obrigatório por estadia; o `slug` da URL é derivado do nome
  automaticamente (cidades repetidas — ex. "Viena", "Berlin" — recebem sufixo
  cronológico: `viena-1`/`viena-2`, `berlin-1`/`berlin-2`).
- **Não inclua dados sensíveis** (número completo de reserva, documentos) —
  o conteúdo publicado é público na URL.
- Dados malformados não derrubam o app: campos inválidos são descartados com
  avisos visíveis na interface, e o restante do roteiro continua navegável.

## Financeiro (Firebase)

A seção Financeiro da home grava os gastos na coleção `financeiro` do Firestore. Sem
configuração, a seção mostra o aviso "Financeiro não configurado" e o resto do site funciona normalmente. O build
exige Node 24 ou superior, por causa do SDK do Firebase.

1. No [Firebase Console](https://console.firebase.google.com), crie um projeto,
   adicione um app web e ative o Firestore em modo produção.
2. Publique as regras: cole o conteúdo de `firestore.rules` em Firestore → Regras e
   clique em Publicar.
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
   `npm run viagem:importar -- --forcar`. Antes de usar `--forcar`, rode
   `npm run viagem:backup` e commite, para não perder edições feitas no Console.
4. Edite a viagem no Console, em Firestore → Dados. Cada destino tem o campo `ordem`
   (1, 2, 3…). Ao criar uma parada nova, preencha-o; o site ordena pela data de início, e
   `ordem` só desempata.
5. Para atualizar o backup no repositório:

   ```bash
   npm run viagem:backup
   git diff public/viagem.json
   ```

## Documentos (Google Drive)

Cada destino tem a seção Documentos. Os arquivos vão para a pasta compartilhada do Drive,
e o registro (nome, tipo, ID no Drive) fica em `destinos/{slug}/anexos`. Só e-mails
listados em `config/autorizados` veem e anexam.

Configuração (uma vez):

1. Firebase Console → Authentication: ative o provedor **Google** e inclua
   `paukadev.github.io` em "Domínios autorizados" (o site publicado). No Firebase
   Hosting, `eurotrip-fb364.web.app` já vem autorizado.
2. Google Cloud Console (mesmo projeto): ative a **Google Drive API** e a **Google Calendar API**.
3. Tela de consentimento OAuth em modo **Teste**, com os escopos `https://www.googleapis.com/auth/drive` e `https://www.googleapis.com/auth/calendar.events`
   (o `drive.file` não enxerga a pasta compartilhada), e cada e-mail autorizado como
   usuário de teste. O aviso "app não verificado" aparece só no primeiro consentimento.
4. Credenciais → OAuth Client ID "Aplicativo da Web", com origens
   `http://localhost:5173` e `https://paukadev.github.io` (origem é só esquema +
   domínio, sem `/eurotrip/`). No Firebase Hosting, use `https://eurotrip-fb364.web.app`.
5. Defina no `.env.local` e nos secrets do GitHub (Settings → Secrets and variables →
   Actions, usados pelo `deploy.yml`):
   `VITE_GOOGLE_CLIENT_ID=<client id>` e
   `VITE_DRIVE_PASTA_ID=1GvbsLXebT1FMxHNgb1GuRTwllSEMttmT`.
6. Firestore: crie `config/autorizados` com o campo `emails` (array de strings em
   minúsculas).
7. Publique de novo as regras: `firebase deploy --only firestore:rules`, ou cole o
   `firestore.rules` atualizado em Firestore → Regras.
8. Dê permissão de **edição** na pasta do Drive a cada e-mail autorizado.

O sino de cada item do roteiro usa a mesma configuração: um toque cria o evento na agenda
de quem tocou, convida os outros e-mails de `config/autorizados` e põe um aviso 40 min
antes. Na primeira vez, o mesmo toque faz o login, que já pede o Drive e a agenda, e cria
o evento. Ao abrir o roteiro, o app confere na agenda quais itens já estão lá e acende o
sino deles; para isso o token do Google fica guardado na aba (sessionStorage) por até 1 h e
some ao fechar a aba ou sair. Sem essa sessão, a página do destino mostra uma barra "Conectar
agenda" (o navegador só abre a janela do Google num toque); sem internet ela não aparece. As regras do Firestore liberam a leitura de `config/autorizados` só para
quem está na lista.

Para tirar um anexo, apague o documento em `destinos/{slug}/anexos` e o arquivo no Drive.

## Publicando (deploy)

O app é 100% estático — qualquer host de arquivos estáticos funciona. Três
opções já configuradas neste repositório:

### Firebase Hosting (recomendado)

`firebase.json` publica `dist/` e as regras do Firestore no projeto `eurotrip-fb364`
(`.firebaserc`). O build roda na sua máquina e lê o `.env.local`, então as variáveis
`VITE_*` precisam estar lá.

```bash
npm i -g firebase-tools   # uma vez
firebase login            # uma vez
npm run build && firebase deploy --only hosting
```

O site fica em `https://eurotrip-fb364.web.app`. Esse domínio já é autorizado no
Firebase Auth; só precisa estar nas origens do OAuth Client (passo 4 de "Documentos").

### GitHub Pages

Workflow em `.github/workflows/deploy.yml`: a cada push em `main`, builda e
publica `dist/` em GitHub Pages automaticamente, configurando o `base` path
do Vite (`VITE_BASE_PATH=/<repo>/`) para que os assets e o `viagem.json`
resolvam corretamente sob o subcaminho do projeto. Ative "GitHub Pages" nas
configurações do repositório (Settings → Pages → Source: GitHub Actions).

### Netlify / Vercel

`netlify.toml` já define o build (`npm run build`) e a pasta de publicação
(`dist`). Basta conectar o repositório — esses hosts servem na raiz do
domínio, então nenhum `base` path adicional é necessário. O mesmo comando
(`npm run build` → publicar `dist/`) funciona em Vercel sem configuração
extra (framework preset "Vite").

Em qualquer host, o roteamento usa hash routes (`/#/destino/:slug`) — isso
evita qualquer configuração de rewrite no servidor para deep link/refresh
funcionarem (ADR-004).

## Funcionamento offline (Não-Objetivo da v1)

**A v1 não funciona offline.** O app depende de acesso online para buscar
`viagem.json` e os assets estáticos na primeira carga (e em qualquer reload)
— não há service worker/cache/PWA nesta versão. Isso é uma decisão de
escopo documentada (ADR-002, PRD "Non-Goals"), não um defeito: o app foi
publicado propositalmente em um host gratuito assumindo acesso online
durante a viagem. Um cache offline (PWA) fica em aberto para uma fase
futura.
