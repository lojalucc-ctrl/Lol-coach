# LoL Coach — Painel do Coach (MVP)

> 🧭 **Mudança de rumo do produto (20-21/08/2026):** o LoL Coach deixou de
> ser uma ferramenta de busca/estatística genérica e virou um **coach
> pessoal por elo e por rota**, centrado no perfil único do próprio
> usuário (sem mais busca manual de outras contas). Antes de mexer em
> qualquer coisa, leia `PROJECT_LOG.md` (histórico completo da decisão) e
> `REFACTOR_PLAN.md` (arquitetura e etapas técnicas). Este README ainda
> documenta corretamente auth, segurança, Supabase e Docker — só as seções
> sobre a tela de busca/análise (`/api/analyze`) estão desatualizadas: esse
> endpoint foi substituído por `/api/onboarding/*` e `/api/coach/analyze`.

Estrutura inicial do projeto Next.js + TypeScript + Supabase, focada em
validar a Trilha de Elo e as chamadas reais à Riot API. **Sem login/cadastro
ainda** — isso é proposital (ver seção "O que falta" mais abaixo).

> 🎨 **Antes de mexer em qualquer tela nova:** leia `DESIGN_SYSTEM.md` —
> documenta a identidade visual (cores, fontes, padrões de componente)
> derivada de análise real do código-fonte de Mobalytics/U.GG. Existe
> justamente pra não depender de memória de conversa entre sessões.

## Comandos

### Com Docker (recomendado — não precisa instalar Node na sua máquina)

```bash
# copie o arquivo de exemplo e preencha com suas chaves do Supabase
cp .env.example .env.local

# sobe o painel em http://localhost:3000 (primeira vez instala tudo, demora um pouco)
docker compose up

# rodar depois de mudar o package.json (reinstala dependências)
docker compose up --build

# rodar a suíte de testes DENTRO do container, sem precisar do painel no ar
docker compose exec app npm test

# ver logs sem travar o terminal
docker compose logs -f

# derrubar tudo
docker compose down
```

### Sem Docker (Node.js 20+ instalado localmente)

```bash
npm install
cp .env.example .env.local   # preencha com suas chaves do Supabase

npm run dev          # sobe o painel em http://localhost:3000, com hot reload
npm test              # roda toda a suíte de testes (Jest)
npm run test:watch     # roda os testes de novo a cada mudança de arquivo
npm run build          # build de produção
npm start                # roda o build de produção (depois de "npm run build")
```

## Design visual: psicologia + Tailwind + Framer Motion

Nesta etapa, o painel ganhou uma camada de UI/UX pensada nos mesmos
princípios de psicologia de jogo já documentados na seção 9 (gamificação)
do documento de planejamento:

- **Status e progresso visível** — a Trilha de Elo é o elemento central,
  com o nó do elo atual pulsando (glow) e os conectores "preenchendo" com
  animação conforme o jogador avança pelas faixas já superadas.
- **Recompensa imediata** — números (PDL, winrate) sobem contando do zero
  ao carregar o painel (`components/AnimatedCounter.tsx`), e as barras de
  métrica enchem com uma passada de brilho (shimmer) por cima, em vez de
  aparecerem já prontas.
- **Sensação de conquista, sem exagero** — badges entram com um "pop"
  (spring), mas sem confete nem som — consistente com o princípio de White
  Hat > Black Hat já registrado na seção 9.1 (motivação genuína de
  progresso, não mecânica de pressão).
- **Fluidez entre telas** — transições suaves (fade/slide) entre
  setup → loading → dashboard, e os cards do dashboard entram em sequência
  (stagger), não todos de uma vez.

**Bibliotecas usadas:** Tailwind CSS (utilitários de layout/espaçamento,
com o tema de cores/fontes já existente estendido em `tailwind.config.js`)
e Framer Motion (as animações). Prefiri Tailwind a Bootstrap porque o
projeto já tinha uma identidade visual própria (dark, dourado/ciano,
hexágonos) bem definida — Tailwind deixa estender esse tema sem brigar com
componentes prontos de um framework genérico como o Bootstrap.

⚠️ **Mesma transparência de sempre:** não consegui instalar
`tailwindcss`, `postcss`, `autoprefixer` nem `framer-motion` aqui pra
testar de verdade (mesma limitação de rede já explicada). Validei a
sintaxe de todos os arquivos `.tsx` com um stub de tipos local e a
consistência de todas as classes CSS usadas contra o `globals.css` — mas
**o resultado visual final só existe pra valer quando você rodar
`npm install` e abrir o painel**. Se algo não ficar como esperado
visualmente, me diga o que apareceu (ou não apareceu) que ajusto.

## Autenticação — agora com Supabase de verdade

O login/cadastro usa o **Supabase Auth de verdade** (`lib/authService.ts`),
não mais o mock. A sessão da aplicação em si (cookie que o navegador
guarda) continua sendo a nossa própria (`lib/session.ts`) — o Supabase cuida
de validar credenciais e guardar o usuário; o cookie da nossa sessão é
quem decide se você está logado neste painel.

- **`pages/login.tsx`** — tela única com toggle Entrar/Criar conta, usando
  as mesmas funções de `lib/validation.ts` para feedback em tempo real.
- **`lib/authService.ts`** — fala com o Supabase Auth (`admin.createUser`,
  `signInWithPassword`) e com a tabela `profiles` (nome, plano). Tem
  rate limiting embutido (`lib/rateLimiter.ts`), mesma regra OWASP/NIST da
  seção 11.1 do documento de planejamento.
- **`lib/passwordHash.ts`**, **`lib/session.ts`**, **`lib/rateLimiter.ts`**
  — continuam os mesmos, TESTADOS.
- **`lib/mockAuthService.ts` e `lib/mockUserStore.ts`** — não são mais
  usados pelas rotas, mas ficaram no projeto como referência/histórico
  (e os testes deles continuam passando, provando que a mesma lógica de
  regras de negócio funciona nos dois lados).
- **`pages/api/billing/upgrade.ts`** — ⚠️ continua **mock de pagamento**
  (não é Stripe/Mercado Pago de verdade), mas agora grava o upgrade direto
  na tabela `profiles` do Supabase — então, diferente da fase anterior,
  esse upgrade agora **sobrevive** a reinícios do servidor.

**O que mudou de verdade:** contas cadastradas agora **persistem** — não
são mais apagadas ao reiniciar o servidor. Isso é o Supabase fazendo o
trabalho dele.

**Bug de arquitetura corrigido na fase mock (ainda vale saber):** os
módulos de estado em memória guardavam dados em `global` para não sofrer
com o Next.js compilando cada rota de API de forma um tanto independente
em desenvolvimento. Isso não afeta mais o fluxo de login (que já não usa
memória), mas `lib/rateLimiter.ts` e `lib/session.ts` continuam usando
esse padrão — vale saber que ele existe.

## Autenticação — confirmação de e-mail de verdade

Depois de descobrir, testando, que `admin.createUser` **não** dispara
e-mail de confirmação nenhum (só o método de cadastro "normal", via
cliente público, faz isso), o fluxo de cadastro mudou:

- **`lib/authService.ts` — `signUp()`** agora usa
  `supabase.auth.signUp()` (cliente público), não mais `admin.createUser`.
  Isso é o que de fato dispara o e-mail de confirmação do Supabase.
- **O cadastro NÃO cria sessão na hora.** A resposta de
  `POST /api/auth/signup` vem com `{ needsEmailConfirmation: true, email }`
  — a tela (`pages/login.tsx`) mostra "confira seu e-mail" em vez de levar
  direto pro painel.
- **`pages/auth/callback.tsx`** (nova) — para onde o Supabase redireciona
  depois que o usuário clica no link do e-mail. Lê o token que vem no
  hash da URL, confirma com o backend (`/api/auth/confirm-callback`) e só
  aí cria a nossa sessão de verdade (cookie).
- **`lib/authService.ts` — `login()`** agora também detecta
  especificamente o caso "e-mail ainda não confirmado" e devolve uma
  mensagem clara para isso (diferente da mensagem genérica de
  credenciais erradas — isso não é informação sensível, já que o próprio
  usuário sabe que acabou de se cadastrar).

## Configurando o Upstash Redis (passo a passo) — importante para a Vercel

**Por que isso existe:** sessão de login e rate limiting ficavam em memória
do processo (com um truque usando `global`) — funcionava bem num servidor
único (Docker/dev), mas **quebra de um jeito imprevisível na Vercel**,
onde cada requisição pode cair numa instância serverless diferente, sem
memória compartilhada nenhuma. Um usuário podia ser deslogado sem motivo
aparente, e o rate limit de login/cadastro podia ser contornado só por
sorte de cair numa instância "virgem". Agora os dois usam Redis (Upstash),
que é compartilhado de verdade entre todas as instâncias.

1. Crie uma conta grátis em [console.upstash.com](https://console.upstash.com)
   (sem cartão de crédito).
2. Clique em **Create Database** → escolha um nome → tipo **Regional**
   (mais barato e rápido que Global, e nosso caso de uso — sessão e rate
   limit de uma aplicação de uma região só — não precisa de Global) →
   escolha uma região perto de onde a Vercel vai rodar suas funções
   (geralmente `us-east-1` é uma aposta segura).
3. Dentro do banco criado, na aba **REST API**, copie dois valores:
   - **UPSTASH_REDIS_REST_URL**
   - **UPSTASH_REDIS_REST_TOKEN**
4. Cole os dois no seu `.env.local`.
5. `npm install` (o pacote `@upstash/redis` já está no `package.json`) e
   reinicie o servidor.
6. **Ao fazer deploy na Vercel:** cole essas mesmas duas variáveis nas
   configurações de Environment Variables do projeto na Vercel (Settings
   → Environment Variables) — sem isso, a aplicação nem sobe em produção
   (o app lança um erro claro se essas variáveis estiverem faltando, em
   vez de falhar silenciosamente).

**Plano gratuito do Upstash:** 500 mil comandos/mês, 256MB — bem folgado
para sessão + rate limiting de um produto nesta fase.

## Configurando o Supabase (passo a passo)

1. Crie uma conta e um projeto em [supabase.com](https://supabase.com) (o
   plano gratuito é suficiente para o MVP).
2. No painel do projeto, vá em **SQL Editor** → cole o conteúdo de
   `sql/001_schema.sql` → **Run**. Depois `sql/002_match_data_schema.sql`
   → **Run**. Depois `sql/003_security_and_admin_schema.sql` → **Run**
   (essa cria a coluna `is_admin` e a tabela de logs de segurança). Depois
   `sql/004_two_factor_schema.sql` → **Run** (colunas do 2FA na `profiles`).
3. Vá em **Authentication → Providers → Email** e **deixe "Confirm email"
   LIGADO** (é o padrão, é o comportamento correto e o que o código espera
   agora).
4. Vá em **Authentication → URL Configuration** e configure:
   - **Site URL**: `http://localhost:3000` (em produção, troque para o
     domínio real)
   - **Redirect URLs**: adicione `http://localhost:3000/auth/callback`
     na lista permitida (sem isso, o Supabase recusa o redirecionamento
     depois da confirmação)
5. Vá em **Project Settings → API** e copie três valores:
   - **Project URL** → vai em `SUPABASE_URL`
   - **anon public** key → vai em `SUPABASE_ANON_KEY`
   - **service_role** key (⚠️ secreta, nunca exponha no navegador) → vai
     em `SUPABASE_SERVICE_ROLE_KEY`
6. Copie `.env.example` para `.env.local` (se ainda não tiver) e cole os
   três valores reais, mais `SITE_URL=http://localhost:3000`.
7. Reinicie o servidor (`docker compose up` de novo, ou `Ctrl+C` e
   `npm run dev` de novo) para carregar as novas variáveis de ambiente.

**Sobre o e-mail em si:** o Supabase tem um envio de e-mail próprio
embutido, mas ele é bem limitado (poucos e-mails por hora, e nem sempre
chega em caixas de e-mail comuns) — suficiente para testar sozinho, mas
**para qualquer teste com mais de uma pessoa, configure um SMTP próprio**
(Resend, Postmark, SES, etc.) em **Authentication → Email Templates →
SMTP Settings**. Isso é necessário antes de qualquer usuário real.

**Teste o fluxo completo:** crie uma conta pelo `/login` → deve aparecer
"confira seu e-mail" → abra o e-mail (confira o spam) → clique no link →
deve cair na tela de callback e, em seguida, no painel já logado → clique
em "Sair" → faça login de novo com a mesma conta → deve entrar
normalmente (sem mais o erro de "e-mail ou senha inválidos").

## Persistência de dados do produto (partidas, trilha de elo, etc.)

Desde esta etapa, as partidas analisadas passam a ser **salvas de
verdade** no Supabase, não só exibidas na tela:

- **`sql/002_match_data_schema.sql`** — cria `partidas`, `trilha_elo`,
  `plano_treino` e `progresso_historico` (as tabelas do diagrama ER da
  seção 5.4 do documento de planejamento que ainda não existiam), todas
  com RLS por dono da linha, igual `profiles`. **Rode este arquivo no SQL
  Editor do Supabase** (depois de já ter rodado `001_schema.sql`).
- **`lib/matchRepository.ts`** — salva (`saveMatches`) e lê
  (`getSavedMatches`) partidas da tabela `partidas`, com upsert por
  `(usuario_id, riot_match_id)` para nunca duplicar a mesma partida.
  TESTADO com um cliente Supabase falso (sem precisar de rede).
- **`pages/api/analyze.ts`** — depois de buscar na Riot, agora também
  salva as partidas no Supabase. Se a gravação falhar, a resposta ainda
  volta normal para o usuário (só fica registrado no log do servidor) —
  perder o histórico de uma vez é bem menos grave que a análise falhar.
- **`pages/api/matches.ts`** (novo) — `GET /api/matches?limit=50` devolve
  as partidas já salvas, sem gastar chamada nenhuma na Riot API. Ainda não
  tem tela usando isso — é a base pronta para uma futura página de
  "meu progresso", sem precisar reanalisar tudo de novo.

**Ainda não implementado nesta etapa:** persistir os cálculos de
`trilha_elo` e `plano_treino` em si (as tabelas já existem, prontas, mas
hoje esses cálculos continuam sendo feitos só na hora, no navegador, a
partir das partidas). Isso é o próximo passo natural quando for construída
a tela de histórico/progresso.

## O que foi testado de verdade (e o que não foi)

Sendo transparente sobre os limites do meu ambiente de desenvolvimento: eu
**não consigo instalar pacotes via npm nem rodar Docker** no sandbox onde
escrevi este código (rede e Docker bloqueados por política do ambiente).
Isso significa:

✅ **Toda a lógica de negócio em `lib/`** (exceto os três arquivos que falam
com o Supabase) foi **compilada com `tsc` em modo `strict`** e **testada de
verdade** — escrevi um executor mínimo de testes compatível com a sintaxe do
Jest (`describe`/`it`/`expect`) só para *rodar* os arquivos de `__tests__/`
aqui no sandbox, já que o pacote `jest` em si não pôde ser instalado. Resultado:
**190 verificações passando**, cobrindo desde o cálculo de CS/min até a
orquestração inteira do `/api/analyze` (com `fetch` mockado simulando as
respostas da Riot API).

Quando você rodar `npm install` de verdade, os mesmos arquivos em
`__tests__/*.test.ts` rodam direto com `npm test` (Jest de verdade, sem
nenhum truque) — é o executor que eu simulei aqui, só que sem simulação.

⚠️ **`lib/supabaseAdmin.ts`, `lib/supabasePublic.ts`, `lib/authService.ts`,
as API Routes (`pages/api/**`), e todos os componentes React (`components/`,
`pages/index.tsx`)** dependem de pacotes (`@supabase/supabase-js`, `next`,
`react`) que eu não consegui instalar para compilar ou testar aqui. Escrevi
esse código seguindo exatamente a API pública documentada de cada
biblioteca, mas **antes de considerar isso pronto**, rode você mesmo:
```bash
npm install
npx tsc --noEmit     # confere se compila sem erro de tipo
npm run dev            # confere se o painel realmente sobe e renderiza
```

## Estrutura do projeto

```
lib/
  types.ts              — tipos compartilhados de todo o domínio
  businessRules.ts        — Trilha de Elo: benchmarks, gaps, plano de treino (TESTADO)
  metricMeta.ts             — labels/formatação de métricas, rotas e elos (TESTADO)
  riotApi.ts                  — chamadas à Riot API + normalização de partida (TESTADO,
                                 inclui validação de plataforma contra SSRF)
  analyzeService.ts             — orquestra Account→Summoner→League→Matches (TESTADO)
  matchRepository.ts              — salva/lê partidas no Supabase (TESTADO)
  planGate.ts                       — limites de cada plano free/pago (TESTADO)
  validation.ts                      — validação de e-mail/senha (TESTADO)
  demoData.ts                         — dataset de demonstração (TESTADO)
  easing.ts                            — função de easing do contador animado (TESTADO)
  passwordHash.ts                       — hash de senha com scrypt nativo (TESTADO)
  rateLimiter.ts                          — bloqueio de tentativas de login (TESTADO)
  session.ts                               — sessão via cookie httpOnly (TESTADO)
  csrf.ts, csrfConstants.ts                  — proteção CSRF, double-submit cookie (TESTADO)
  apiClient.ts                                — fetch wrapper do navegador, anexa CSRF sozinho
  authService.ts, supabaseAdmin.ts, supabasePublic.ts  — auth REAL com Supabase (cadastro,
                                                           login, confirmação de e-mail,
                                                           recuperação de senha, upgrade)
  mockAuthService.ts, mockUserStore.ts  — versão mock, sem uso ativo, só de referência
__tests__/            — um arquivo de teste por módulo de lib/, todos rodando
components/            — EloLadder, MetricBars, DiagnosticoChips, PlanoTreino,
                           SimulacaoSonho, Gamificacao, HistoricoPartidas, ProgressoChart,
                           AnimatedCounter, PasswordInput (mostrar/ocultar senha)
pages/
  login.tsx                — tela de login/cadastro (toggle), validação em tempo real
  forgot-password.tsx        — pede e-mail de recuperação
  auth/callback.tsx            — confirma e-mail depois do clique no link
  auth/reset-password.tsx        — escolhe senha nova depois do clique no link
  index.tsx                        — o painel do coach (exige sessão, redireciona pra /login)
  api/analyze.ts                     — busca real na Riot API (chave vem de RIOT_API_KEY_DEV)
  api/matches.ts                       — histórico salvo, sem gastar chamada na Riot
  api/csrf.ts                            — garante que o cookie CSRF existe
  api/auth/signup.ts, login.ts, logout.ts, me.ts, confirm-callback.ts,
      forgot-password.ts, reset-password.ts  — autenticação completa
  api/billing/upgrade.ts                       — ⚠️ MOCK de pagamento (não é gateway real ainda)
sql/001_schema.sql, 002_match_data_schema.sql  — schema completo do Supabase
styles/globals.css        — tema visual (dark, Hextech gold/teal) + Tailwind
Dockerfile                  — build de produção (multi-stage)
docker-compose.yml            — ambiente de desenvolvimento (hot reload)
```

## Variáveis de ambiente

Ver `.env.example`. Resumo:
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — do seu
  projeto Supabase (ver seção de configuração acima). Obrigatórias.
- `SITE_URL` — usada para montar os links de retorno dos e-mails
  (confirmação de cadastro e recuperação de senha). Em produção, troque
  para o domínio real.
- `RIOT_API_KEY_DEV` — **obrigatória**. O painel não pede mais a chave da
  Riot no formulário — ela vem só daqui, lida no servidor. Gere a sua em
  developer.riotgames.com (dura 24h) e cole aqui; quando vencer, troque o
  valor e reinicie o servidor. Antes de produção de verdade, troque pela
  chave de produção da Riot (não expira, mas exige aprovação da Riot
  descrevendo o produto).

## Segurança: rate limit no cadastro, CAPTCHA, headers e logs

- **Rate limit no cadastro** — `lib/rateLimiter.ts::checkFixedWindowLimit`,
  diferente do limitador de login (que é por e-mail, com backoff
  progressivo em cima de falhas): aqui é por IP, janela fixa (5 cadastros
  por hora por padrão), contando toda tentativa, com sucesso ou sem. Mesmo
  princípio aplicado à recuperação de senha (evita usar o formulário para
  floodar a caixa de entrada de terceiros).
- **CAPTCHA (Cloudflare Turnstile)** — `lib/captcha.ts` + `components/Turnstile.tsx`,
  conectado nas telas de cadastro e "esqueci minha senha". Sem as variáveis
  de ambiente (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`)
  configuradas, a verificação é **pulada silenciosamente** (com aviso no
  log do servidor) — funciona em desenvolvimento, mas não protege nada até
  você criar a conta gratuita na Cloudflare e preencher essas duas chaves.
- **Headers de segurança** — `next.config.js` já envia CSP, HSTS,
  X-Frame-Options, X-Content-Type-Options, Referrer-Policy e
  Permissions-Policy em toda resposta. HTTPS forçado não foi implementado
  à parte porque a Vercel já cuida disso na borda (mas o header HSTS ainda
  é enviado, reforçando isso para o navegador).
- **Logs de segurança + painel do dono** — toda ação sensível (login,
  cadastro, logout, confirmação de e-mail, recuperação de senha, upgrade
  de plano, rejeição de CSRF) grava uma linha em `security_events`
  (`sql/003_security_and_admin_schema.sql`). O painel em **`/admin`** (só
  acessível por quem tem `profiles.is_admin = true`) mostra estatísticas
  agregadas e os últimos eventos. **Não há link visível para `/admin` em
  lugar nenhum do produto** — é proposital, acesso só por URL direta.

### Como virar admin (só você, manualmente)

Não existe nenhuma rota que deixe alguém se promover a admin sozinho —
isso é de propósito. Para você (dono do produto) acessar `/admin`:

1. Cadastre-se normalmente no produto.
2. No Supabase → **Table Editor → profiles** → ache sua linha (pelo
   e-mail) → edite a coluna **`is_admin`** para `true`.
3. Saia e entre de novo (para a checagem valer na próxima navegação) e
   acesse `http://localhost:3000/admin`.

### Uso e custos no painel do admin

O `/admin` também mostra uma seção "Uso e custos das ferramentas"
(Supabase, Upstash, Vercel). **Importante ser honesto sobre isso:**
pesquisei bastante e nenhuma das três tem uma API pública estável que
devolva "quanto % do plano grátis você já usou" — cada uma só mostra isso
no próprio painel visual. Por isso, essa seção do nosso painel:
- Sempre traz um **link direto** pro painel de uso real de cada
  ferramenta (sempre correto, é a fonte oficial);
- Complementa com números que **calculamos nós mesmos** (quantidade de
  usuários, partidas salvas, eventos de segurança) — dá uma noção de
  crescimento, mas não é o mesmo que "% de armazenamento usado".

Se um dia essas empresas publicarem uma API de uso oficial, `lib/usageTracking.ts`
é o lugar certo para plugar isso (a estrutura já foi pensada para isso).

## Autenticação em duas etapas (2FA), exclusão de conta e Termos de Uso

- **2FA implementado do zero** (`lib/totp.ts`) — mesmo algoritmo do Google
  Authenticator/Authy (RFC 6238), sem depender de nenhum serviço externo.
  **Testado contra os vetores de teste oficiais da própria RFC** — isso dá
  confiança real de que funciona com qualquer app autenticador de
  verdade, não só "consistente consigo mesmo". Fica em
  `pages/settings.tsx` (tela de "Segurança", linkada no painel principal).
  - Não geramos QR code — o segredo aparece como texto pra digitar
    manualmente no app (evita mandar o segredo pra um serviço de terceiro
    só pra desenhar a imagem). Praticamente todo app autenticador aceita
    "entrada manual" como alternativa ao escaneamento.
  - Gera 10 códigos de recuperação de uso único (mostrados **uma vez só**,
    guardados como hash) — caso o usuário perca o celular.
  - Login com 2FA ativo passa por um estado intermediário no Redis (5 min
    de validade, `lib/session.ts::createPendingTwoFactor`) — a sessão de
    verdade só é criada depois do código confirmado.
- **Exclusão de conta self-service** (`lib/authService.ts::deleteAccount`)
  — exige senha atual (ação irreversível). O banco já tinha
  `on delete cascade` configurado em tudo (perfil, partidas, trilha de
  elo, plano de treino, progresso) — apagar o usuário no Supabase Auth já
  apaga o resto sozinho. Só `security_events` mantém o registro (sem
  apontar mais pro usuário), de propósito, para auditoria.
- **Termos de Uso** (`pages/termos.tsx`) — inclui o aviso que a Riot Games
  exige literalmente (Seção 6 da política "Legal Jibber Jabber") para
  qualquer produto de terceiro construído sobre a API deles. Confirmei o
  texto exato via pesquisa antes de escrever, para não arriscar errar uma
  exigência contratual de verdade.

### Como testar 2FA

1. Rode `sql/004_two_factor_schema.sql` no Supabase (se ainda não rodou).
2. Logado no painel, clique em **"Segurança"** no topo → **"Ativar 2FA"**.
3. Copie o código mostrado e adicione manualmente num app autenticador
   (Google Authenticator, Authy, etc. — procure "entrada manual" ou
   "inserir chave de configuração", em vez de escanear QR).
4. Digite o código de 6 dígitos que o app mostrar → confirma.
5. Guarde os 10 códigos de recuperação mostrados (só aparecem uma vez).
6. Saia e entre de novo — agora deve pedir o código do app depois da senha.
7. Para desativar: volta em "Segurança" → "Desativar 2FA" → confirma com a senha.

⚠️ Mesmo aviso de sempre: não pude testar a chamada de rede real ao
Supabase aqui — mas o algoritmo do TOTP em si (a parte mais arriscada de
errar) foi validado contra a especificação oficial, com 19 testes.

## Política de Privacidade (LGPD) e Termos de Uso

Criei `pages/privacidade.tsx` (rota `/privacidade`) e `pages/termos.tsx`
(rota `/termos`), já linkados no formulário de cadastro ("Ao criar sua
conta, você concorda com nossos Termos de Uso e nossa Política de
Privacidade"). A Política de Privacidade cobre a estrutura da LGPD: quais
dados coletamos, finalidade, base legal, compartilhamento com terceiros
(Supabase, Riot Games, Cloudflare), retenção, segurança, cookies, e os
direitos do titular (Art. 18). Os Termos de Uso cobrem regras de uso,
responsabilidade, e incluem o aviso obrigatório da Riot Games (Seção 6 da
"Legal Jibber Jabber" — texto exigido literalmente, confirmado por
pesquisa, não é redação nossa).

⚠️ **Isto não é aconselhamento jurídico.** São pontos de partida sólidos,
não documentos prontos para publicar. Os campos marcados com
`[PREENCHER: ...]` em ambos os textos (razão social, CNPJ, e-mail de
contato/DPO, data de publicação, foro) precisam ser completados com dados
reais, e um advogado deveria revisar os dois antes do lançamento —
principalmente se o produto ganhar um gateway de pagamento de verdade
(dados de cobrança têm regras próprias).

## Segurança: CSRF e recuperação de senha

- **Troca de senha derruba todas as sessões ativas** — achado real durante
  esta revisão: `resetPassword` trocava a senha, mas nada impedia uma
  sessão já aberta (ex.: de um invasor) de continuar válida depois disso.
  Agora, ao trocar a senha, `lib/session.ts::destroyAllUserSessions`
  invalida toda sessão daquele usuário — o próprio dono da conta também é
  deslogado e precisa entrar de novo com a senha nova, que é o
  comportamento esperado (e seguro).

- **CSRF (Cross-Site Request Forgery)** — não tem nada a ver com JWT (não
  usamos JWT neste projeto); é uma proteção separada. Toda rota que muda
  estado (login, cadastro, logout, upgrade, analyze, confirmação de
  e-mail, recuperação de senha) agora exige um token CSRF válido, no
  padrão "double-submit cookie": `lib/csrf.ts` gera um cookie não-httpOnly
  com um valor aleatório; o frontend (`lib/apiClient.ts`) lê esse valor e
  manda de volta num header a cada requisição; o servidor só aceita se o
  header bater com o cookie. Um site malicioso não consegue ler esse
  cookie (a política de mesma origem do navegador impede), então não
  consegue forjar o header — TESTADO (14 verificações).
- **Recuperação de senha** — fluxo completo: `pages/forgot-password.tsx`
  (pede o e-mail) → Supabase manda link de recuperação →
  `pages/auth/reset-password.tsx` (escolhe senha nova) → volta pro login.
  Mesma lógica de "resposta genérica" do login: pedir recuperação para um
  e-mail que não existe dá a mesma resposta de sucesso, para não revelar
  quais e-mails têm conta.
- **Mostrar/ocultar senha** — `components/PasswordInput.tsx`, reutilizado
  no login, cadastro e troca de senha.

## Como testar o fluxo completo agora

1. Configure o Supabase e o `.env.local` (seções acima) e reinicie o servidor.
2. Suba o projeto (`docker compose up` ou `npm run dev`).
3. Acesse `http://localhost:3000` — como ainda não há sessão, redireciona
   sozinho para `/login`.
4. Clique em "Criar conta", preencha nome/e-mail/senha (mínimo 10
   caracteres) e envie.
5. Aparece "confira seu e-mail" — abra o e-mail de confirmação e clique
   no link. Você cai na tela de callback e, em seguida, no painel já logado.
6. No topo, o badge mostra "Free". Clique em "⚡ Fazer upgrade (mock)" para
   simular virar pago — o teto de metas do plano de treino muda na hora, e
   agora fica gravado de verdade na tabela `profiles`.
7. Clique em "Analisar minha conta" com um Riot ID de verdade — não pede
   mais chave da Riot (ela já vem do `.env.local`).
8. "Sair" encerra a sessão e volta pro login.
9. Na tela de login, clique em "Esqueci minha senha", informe o e-mail,
   abra o link recebido, escolha uma senha nova, e faça login com ela.
10. **Teste do CSRF:** abra o DevTools (F12) → Application/Storage →
    Cookies → confirme que existe um cookie `lolcoach_csrf`. Se você
    apagar esse cookie manualmente e tentar enviar qualquer formulário,
    a requisição deve ser recusada com 403 até a página recarregar.

## Decisões desta etapa (e por quê)

- **Login/cadastro real, com Supabase de verdade.** A tela (`pages/login.tsx`)
  e as regras de segurança (hash de senha do lado do Supabase, rate
  limiting, sessão via cookie) já são de verdade, e agora a persistência
  também é. O `mockAuthService.ts` continua no projeto como referência —
  prova que a mesma regra de negócio funciona nos dois lados.
- **`/api/analyze` fechou o TODO da etapa anterior**: agora exige sessão
  (401 se não estiver logado) e usa `session.plan` de verdade, em vez do
  `plan="free"` fixo. O corte por plano (`clampMatchCount`) continua
  aplicado do mesmo jeito.
- **A "prévia de plano" antiga foi removida** — não faz mais sentido agora
  que existe plano de verdade vindo da sessão.
- **Upgrade de plano é mock, propositalmente escancarado no código.** O
  comentário em `pages/api/billing/upgrade.ts` explica a regra de
  segurança para quando o gateway de pagamento real entrar (nunca liberar
  o plano a partir de uma chamada iniciada pelo cliente).
- **CORS deixou de ser problema.** Diferente do mini-simulador (que
  precisava do `proxy.js` rodando à parte), aqui `/api/analyze` roda dentro
  do próprio Next.js — o navegador fala só com o Next.js, e é o Next.js quem
  fala com a Riot.

## Próximo encaixe natural

O login/cadastro e o controle de plano já funcionam de ponta a ponta (com
dados mock). Os próximos encaixes naturais do roadmap (seção 8 do
documento de planejamento) são: trocar `mockAuthService`/`mockUserStore`
pelo Supabase de verdade (basta seguir `sql/001_schema.sql` e trocar os
imports nas API Routes — a assinatura é idêntica), e integrar um gateway
de pagamento real no lugar do `mockUpgradeToPaid`.
