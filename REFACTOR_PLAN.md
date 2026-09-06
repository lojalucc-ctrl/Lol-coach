# PLANO DE REFATORAÇÃO — LoL Coach (Coach Pessoal por Elo)

> Este documento traduz as decisões registradas em `PROJECT_LOG.md` em um plano
> técnico de refatoração. Leia o `PROJECT_LOG.md` primeiro para o histórico
> completo de decisões; este arquivo foca no **como construir**.

---

## 1. Resumo da mudança de rumo

| Antes | Depois |
|---|---|
| Usuário digita nickname de **qualquer** jogador para buscar dados | Usuário só vê dados da **própria conta**, vinculada no cadastro |
| Ferramenta de busca/estatística genérica (competindo com U.GG/Mobalytics) | Coach pessoal, personalizado por elo e por rota |
| Sem onboarding | Onboarding de 4 perguntas + revelação animada de dados |
| Sem camada de IA | IA como "coração do projeto", com prompt-especialista + dados calculados |
| Dados tratados de forma genérica (médias da partida toda) | Métricas segmentadas por fase do jogo, por rota, comparadas a jogadores de elite |

**O que é preservado integralmente:** toda a camada de segurança (auth, CSRF,
captcha, rate limit, 2FA, security log, admin), a base de Next.js + Supabase +
Upstash, e os 190 testes existentes que cobrem essa camada.

---

## 2. Arquitetura alvo (visão geral)

```mermaid
flowchart TB
    subgraph Cliente["Frontend (Next.js)"]
        A[Cadastro / Login] --> B[Onboarding 4 perguntas]
        B --> C[Dashboard do Coach]
    end

    subgraph API["API Routes (Next.js)"]
        D[/api/onboarding/]
        E[/api/coach/analyze/]
        F[/api/coach/chat/]
    end

    subgraph Dados["Camada de Dados"]
        G[(Supabase - Postgres\nusuários, perfis, partidas)]
        H[(Cache Riot / Data Dragon\natualização diária)]
        I[Arquivo estático JSON\nconhecimento macro/micro/rota]
    end

    subgraph Externo["Serviços Externos"]
        J[Riot Games API]
        K[Modelo de IA\nHaiku/GPT-4o mini]
    end

    subgraph Estatistica["Camada Estatística (sem IA)"]
        L[Cálculo de métricas por fase/rota]
        M[Comparação vs. elite\nChallenger/GM/Mestre]
    end

    B --> D
    D --> J
    D --> G
    C --> E
    E --> G
    E --> L
    L --> M
    M --> G
    E --> I
    E --> K
    C --> F
    F --> K
    F --> I
    F --> G
    H --> J
    H --> G
```

---

## 3. Fluxo do usuário (novo)

```mermaid
sequenceDiagram
    actor U as Usuário
    participant FE as Frontend
    participant API as API /onboarding
    participant Riot as Riot API
    participant DB as Supabase

    U->>FE: Cria conta (cadastro)
    FE->>U: Tela 1 - "Qual seu Riot ID?"
    U->>FE: Nickname#TAG
    FE->>API: POST /api/onboarding/riot-id
    API->>Riot: Busca conta, elo, partidas recentes
    Riot-->>API: Dados da conta
    API->>DB: Salva snapshot inicial do perfil
    API-->>FE: Dados prontos
    FE->>U: Loading dinâmico ("Buscando partidas...", "Calculando elo...")
    FE->>U: Flash 1 - Elo atual
    FE->>U: Flash 2 - Rotas mais jogadas
    FE->>U: Flash 3 - Campeões mais jogados
    FE->>U: Flash 4 - Insight/probabilidade personalizada
    FE->>U: Tela 2 - "Qual rota você quer ser main?"
    U->>FE: Escolhe rota
    FE->>U: Tela 3 - "Qual seu objetivo de elo?"
    U->>FE: Escolhe objetivo
    FE->>U: Tela 4 - "Quanto tempo tem para treinar?"
    U->>FE: Informa tempo
    API->>DB: Salva perfil completo + calcula ritmo saudável
    FE->>U: Redireciona para o Dashboard do Coach
```

---

## 4. Modelo de dados (novo/ajustado)

```mermaid
erDiagram
    USERS ||--o{ PLAYER_PROFILES : "possui"
    PLAYER_PROFILES ||--o{ MATCH_SNAPSHOTS : "gera"
    PLAYER_PROFILES ||--o{ COACH_SESSIONS : "recebe"
    ROLE_BENCHMARKS ||--o{ COACH_SESSIONS : "referencia"

    USERS {
        uuid id PK
        string email
        timestamp created_at
    }

    PLAYER_PROFILES {
        uuid id PK
        uuid user_id FK
        string riot_puuid
        string riot_nickname
        string riot_tag
        string main_role
        string elo_atual
        string objetivo_elo
        int tempo_disponivel_min_semana
        int ritmo_sugerido_min_semana
        timestamp onboarding_completed_at
    }

    MATCH_SNAPSHOTS {
        uuid id PK
        uuid profile_id FK
        string match_id
        string role
        jsonb metricas_por_fase
        timestamp criado_em
    }

    ROLE_BENCHMARKS {
        uuid id PK
        string role
        string elo_referencia
        jsonb metricas_medias
        string patch_version
        timestamp atualizado_em
    }

    COACH_SESSIONS {
        uuid id PK
        uuid profile_id FK
        jsonb dados_estatisticos_entrada
        text resposta_ia
        string modelo_usado
        timestamp criado_em
    }
```

**Notas:**
- `ROLE_BENCHMARKS` guarda os agregados de jogadores de elite por rota/patch —
  é a tabela que alimenta a comparação estatística (clusterização).
- `MATCH_SNAPSHOTS` guarda métricas já processadas por fase do jogo (não a
  partida crua), para não reprocessar toda vez.
- Tabelas de segurança/auth existentes (sql/001 a 004) **não mudam**.

> **Nota de implementação (21/08/2026, atualizada):** o modelo de dados
> passou por uma segunda mudança na mesma sessão, depois que o usuário
> apontou que faltava suporte a múltiplas contas de LoL por usuário (ver
> PROJECT_LOG.md, "MULTIPLAS CONTAS DE LOL POR USUARIO"). O estado final,
> implementado em `sql/006_multi_account_schema.sql`, é:
> - `PLAYER_PROFILES` do diagrama acima virou `riot_accounts` — mas agora
>   várias linhas por usuário (uma por conta de LoL vinculada), não uma só.
> - `profiles` ficou enxuta: só guarda `active_riot_account_id` (qual
>   conta está selecionada no seletor) e `onboarding_completed_em` (se o
>   usuário já passou pelo onboarding da primeira conta).
> - `ROLE_BENCHMARKS`/`COACH_SESSIONS` continuam exatamente como no
>   diagrama, ainda vazias.
> - `partidas` (a versão real de `MATCH_SNAPSHOTS` já implementada desde
>   002) ganhou `riot_account_id`: partidas de contas diferentes do mesmo
>   usuário nunca se misturam. A segmentação por fase de jogo (0-10min
>   etc.) continua sendo trabalho futuro, independente desta mudança.

---

## 5. Camada estatística vs. camada de IA

```mermaid
flowchart LR
    subgraph Camada1["1. Camada Estatística (determinística)"]
        A1[Dados brutos da partida\nRiot Match-V5] --> A2[Segmentação por fase\n0-10min / 10-20min / 20min+]
        A2 --> A3[Cálculo por rota]
        A3 --> A4[Comparação percentil\nvs. ROLE_BENCHMARKS]
        A4 --> A5[Saída: números e gaps\nex: 'CS/min 10min: 5.2 vs 7.8 elite']
    end

    subgraph Camada2["2. Camada de IA (interpretativa)"]
        B1[Prompt de sistema\nespecialista macro/micro/rota] --> B3[Modelo de IA]
        A5 --> B3
        B2[Base de conhecimento estático\nJSON versionado] --> B3
        B3 --> B4[Saída: explicação pedagógica\n+ plano de treino personalizado]
    end
```

Isso implementa exatamente a divisão acordada: cálculos objetivos primeiro,
IA só para interpretar e comunicar — evitando gastar tokens de IA em tarefas
que são matemática pura.

---

## 6. Base de conhecimento (macro/micro/rota)

Decisão registrada: começar com **arquivo estático versionado no código**
(baixo custo, muda pouco), com caminho de evolução para RAG se o volume de
conteúdo crescer muito.

```
/lib/knowledge/
  ├── macro.json          # conceitos gerais de macro (visão de mapa, objetivos)
  ├── micro.json          # conceitos de mecânica (fase 2, não prioridade agora)
  ├── roles/
  │   ├── top.json
  │   ├── jungle.json
  │   ├── mid.json
  │   ├── adc.json
  │   └── support.json
  └── index.ts             # helper para montar o bloco de contexto do prompt
```

Caminho de evolução futura (não fazer agora): se o conteúdo crescer muito
(centenas de páginas), migrar para busca semântica com `pgvector` dentro do
próprio Supabase (mesma infra, sem contratar serviço novo).

---

## 7. Etapas da refatoração (ordem sugerida)

> **Status em 21/08/2026:** etapas 0 a 3 implementadas e no código (ver
> PROJECT_LOG.md, seção "REFATORAÇÃO ESTRUTURAL EXECUTADA"). Etapas 4, 6 e
> 7 têm a **interface/estrutura pronta** (esqueleto), mas a lógica real
> ainda não foi escrita — isso é intencional: a alimentação de dados
> (JSON de conhecimento, cluster + dados de jogadores de elite) e a
> integração de IA são a próxima fase, combinada separadamente com o
> usuário. Etapa 5 (popular benchmarks) e etapa 8 (dashboard já usa o
> perfil, mas ainda mostra o mesmo cálculo "de partida inteira" — a
> segmentação por fase é o que falta) dependem diretamente da etapa 4.
> Etapa 9 (job de atualização do Data Dragon) não foi iniciada.

```mermaid
flowchart TD
    E0["Etapa 0 ✅\nCongelar o que existe"] --> E1
    E1["Etapa 1 ✅\nRemover busca manual de outros jogadores"] --> E2
    E2["Etapa 2 ✅\nsql/005: player profile fields,\nrole_benchmarks, coach_sessions"] --> E3
    E3["Etapa 3 ✅\nOnboarding: 4 telas + loading + flashes"] --> E4
    E4["Etapa 4 🔲 (esqueleto)\nlib/coachAnalytics.ts — segmentação por fase"] --> E5
    E5["Etapa 5 🔲\nPopular role_benchmarks com dados de elite"] --> E6
    E6["Etapa 6 🔲 (esqueleto)\nlib/knowledge/*.json — ainda vazios"] --> E7
    E7["Etapa 7 🔲 (esqueleto)\nlib/coachAI.ts — prompt + chamada de IA"] --> E8
    E8["Etapa 8 ⚠️ parcial\nDashboard já usa o perfil,\nfalta granularidade por fase"] --> E9
    E9["Etapa 9 🔲\nJob diário Data Dragon"]
```

### Detalhamento por etapa

**Etapa 0 — Congelar.** ✅ Feito. Nenhum código foi apagado antes de mapear
a estrutura atual (auth, riotApi, businessRules, matchRepository, sql
001-004) — só depois disso a remoção da etapa 1 começou.

**Etapa 1 — Remover busca manual.** ✅ Feito. `pages/api/analyze.ts` (aceitava
gameName/tagLine/platform de qualquer conta) foi **apagado**. `pages/index.tsx`
não tem mais nenhum campo de input para buscar Riot ID — carrega
automaticamente via `GET /api/coach/analyze` (novo), que só aceita a
identidade Riot já vinculada ao perfil do usuário logado.

**Etapa 2 — Migrations novas.** ✅ Feito, com uma diferença do desenho
original: em vez de uma tabela `player_profiles` separada, os campos novos
(`riot_puuid`, `rota_main`, `elo_objetivo`, `tempo_disponivel_min_semana`,
`ritmo_sugerido_min_semana`, `onboarding_completed_em`) foram acrescentados
à tabela `profiles` já existente (`sql/005_onboarding_schema.sql`) — ela já
guardava `riot_game_name`/`riot_tag_line`/`riot_region` desde
`001_schema.sql`, então não fazia sentido duplicar em outra tabela.
`role_benchmarks` e `coach_sessions` foram criadas como no diagrama da
seção 4, mas ainda vazias — populá-las é a etapa 5, ainda não feita.
`match_snapshots` (métricas por fase) **não foi criada ainda**: sua forma
exata depende de decisões da etapa 4 (que dados de timeline exatamente
segmentar), então criar a tabela antes seria adivinhar o schema.

**Etapa 3 — Onboarding.** ✅ Feito. Rota `/onboarding` (`pages/onboarding/index.tsx`),
protegida por sessão, com as 4 perguntas na ordem definida com o usuário
(Riot ID → rota main → objetivo de elo → tempo disponível), tela de
loading com mensagens alternadas (`components/OnboardingLoading.tsx`) e
sequência de flashes (`components/OnboardingFlash.tsx`), usando Framer
Motion. `pages/api/auth/me.ts` agora devolve `onboardingCompleted` para o
dashboard decidir se redireciona para `/onboarding`.

**Etapa 4 — Camada estatística.** 🔲 Esqueleto only. `lib/coachAnalytics.ts`
documenta as assinaturas de `computePhaseMetrics` (segmentação por fase a
partir do timeline da Riot) e `compareToRoleBenchmark` (comparação com
elite), mas ambas lançam `NotImplementedError` de propósito — a lógica
real é a próxima fase do trabalho.

**Etapa 5 — Popular benchmarks.** ⚠️ Script pronto (`scripts/collect-elite-benchmarks.js`,
23/08/2026), coleta real ainda não executada. Busca jogadores de elite
(com fallback Challenger/GM/Mestre → Diamante I/Esmeralda I se a Riot não
devolver `puuid` na lista de topo), calcula métricas de PARTIDA INTEIRA
(ainda sem segmentação por fase — isso é uma "Etapa 5B" futura) e grava em
`role_benchmarks`. Rodar com `npm run collect-benchmarks` (dry-run) ou
`-- --write` (grava de verdade). Ver PROJECT_LOG.md para os detalhes
completos, incluindo um problema de compatibilidade real com a Riot API
que foi descoberto e contornado antes de escrever o código.

**Etapa 6 — Base de conhecimento.** 🔲 Esqueleto only. A estrutura de pastas
já existe exatamente como planejado (`lib/knowledge/macro.json`,
`micro.json`, `roles/*.json`, `index.ts`), e `buildKnowledgeContext()` já
funciona de verdade — mas todo JSON está vazio (`"conceitos": []`).
Escrever o conteúdo real é a próxima fase.

**Etapa 7 — Integração com IA.** 🔲 Esqueleto only. `lib/coachAI.ts`
documenta `buildCoachSystemPrompt` e `askCoach` com as decisões já tomadas
(engenharia de prompt, não treinar modelo próprio; combinar conhecimento
estático + benchmarks + dados do usuário; começar com Haiku 4.5 ou GPT-4o
mini) registradas em comentário, mas sem implementação — ambas lançam
`NotImplementedError` de propósito.

**Etapa 8 — Dashboard.** ⚠️ Parcialmente feito. `pages/index.tsx` já não
depende mais de input manual — carrega automaticamente o perfil do
usuário via `/api/coach/analyze` e usa exatamente as mesmas contas de
`businessRules.ts` (aggregate, gaps, plano de treino) de antes. O que
ainda falta: essas contas continuam sendo sobre a "partida inteira", não
segmentadas por fase — isso só é possível depois da etapa 4.

**Etapa 9 — Manutenção contínua.** Job diário verificando
`ddragon.leagueoflegends.com/api/versions.json`; se mudar, atualizar cache
de dados estáticos do jogo automaticamente.

---

## 8. O que foi reaproveitado sem alterar

- `lib/authService.ts`, `session.ts`, `csrf.ts`, `captcha.ts`,
  `rateLimiter.ts`, `passwordHash.ts`, `totp.ts`, `securityLog.ts`,
  `adminAuth.ts`, `adminStats.ts` — camada de segurança, intocada.
- `pages/login.tsx` e o design system (`DESIGN_SYSTEM.md`) — o onboarding
  novo segue os mesmos tokens visuais já definidos (nenhuma cor/fonte nova
  inventada; as classes novas em `globals.css` reaproveitam as variáveis
  existentes).
- `lib/riotApi.ts` e `lib/analyzeService.ts` — continuam sendo a porta de
  entrada para a Riot API, só mudou **quem chama** (sempre o perfil do
  usuário logado, nunca mais um Riot ID arbitrário vindo do cliente).
- `lib/businessRules.ts` — reaproveitado tanto no dashboard quanto nos
  flashes do onboarding (`buildOnboardingFlash`), sem duplicar lógica de
  cálculo de gap/benchmark.
- `pages/api/matches.ts` — já operava sobre `session.userId`, não precisou
  de nenhuma mudança.
- Estrutura de testes (Jest) e os 190 testes existentes — nenhum teste
  antigo foi removido ou teve sua asserção alterada; só foram adicionados
  novos.

## 9. O que foi removido/descontinuado (feito)

- `pages/api/analyze.ts` — **apagado**. Substituído por
  `pages/api/coach/analyze.ts`, que não aceita mais gameName/tagLine/
  platform do cliente.
- O formulário de busca manual em `pages/index.tsx` (campos de Riot ID,
  região, quantidade de partidas, checkbox de ranqueadas) — removido por
  completo. O modo demo (dados fictícios, não é busca de ninguém real)
  permanece só como fallback dentro da tela de erro.

## 10. Arquivos criados/alterados nesta sessão (21/08/2026)

**Novos:**
`sql/005_onboarding_schema.sql`, `lib/onboardingService.ts`,
`lib/playerProfileRepository.ts`, `lib/coachAnalytics.ts` (esqueleto),
`lib/coachAI.ts` (esqueleto), `lib/knowledge/{macro,micro}.json`,
`lib/knowledge/roles/{top,jungle,mid,adc,support}.json` (todos vazios),
`lib/knowledge/index.ts`, `pages/api/onboarding/riot-id.ts`,
`pages/api/onboarding/complete.ts`, `pages/api/coach/analyze.ts`,
`pages/onboarding/index.tsx`, `components/OnboardingLoading.tsx`,
`components/OnboardingFlash.tsx`, `__tests__/onboardingService.test.ts`,
`__tests__/playerProfileRepository.test.ts`.

**Alterados:** `lib/types.ts` (novos tipos + `puuid` em `AccountInfo`),
`lib/validation.ts` (validações de onboarding), `lib/analyzeService.ts`
(retorna `puuid`), `lib/demoData.ts` (puuid fictício),
`pages/api/auth/me.ts` (retorna `onboardingCompleted`), `pages/index.tsx`
(reescrito), `styles/globals.css` (classes de onboarding),
`components/SimulacaoSonho.tsx`/`lib/riotApi.ts`/`lib/planGate.ts`
(comentários desatualizados corrigidos), `README.md` (nota de
redirecionamento no topo).

**Removidos:** `pages/api/analyze.ts`.

## 11. Evolução: múltiplas contas de LoL por usuário (21/08/2026)

Depois da refatoração inicial (seções 1-10), o usuário identificou uma
lacuna: o modelo só suportava 1 conta de LoL por usuário, então trocar de
conta perderia o progresso da anterior. Isso foi corrigido na mesma
sessão — ver PROJECT_LOG.md ("MULTIPLAS CONTAS DE LOL POR USUARIO") para
o histórico completo. Resumo do que mudou:

- `sql/006_multi_account_schema.sql` — nova tabela `riot_accounts` (várias
  por usuário), `profiles` enxuta com só `active_riot_account_id`,
  `partidas` ganhou `riot_account_id`.
- `lib/riotAccountRepository.ts` substitui `lib/playerProfileRepository.ts`
  (apagado).
- `lib/matchRepository.ts` passa a escopar tudo por `riot_account_id`.
- Novos endpoints `pages/api/accounts/list.ts` e `pages/api/accounts/switch.ts`.
- `pages/api/onboarding/riot-id.ts`/`complete.ts` viraram a mesma ação de
  "vincular/configurar uma conta", reutilizada tanto na primeira conta
  quanto em "adicionar outra conta" (`pages/onboarding/index.tsx?modo=adicionar`).
- Novo componente `components/AccountSwitcher.tsx` no cabeçalho do
  dashboard.

Isso não muda nada das etapas 4-9 (camada estatística, base de
conhecimento, IA) — elas continuam pendentes exatamente como descrito na
seção 7, só que agora operam sobre "a conta ativa" em vez de "a única
conta do usuário", o que já era necessário de qualquer forma.

## 12. Perguntas em aberto para a próxima sessão

> ✅ **Concluído em 25/08/2026** (ver PROJECT_LOG.md, "O APP USAR DADOS
> REAIS + CAMADA DE IA IMPLEMENTADA"): as duas pendências da sessão
> anterior estão feitas — o dashboard já usa `role_benchmarks` de verdade
> (só no bracket Mestre+, que é o único medido) e `lib/coachAI.ts` chama
> a Anthropic de verdade via `/api/coach/ask`, com botão no dashboard.
> Continua pendente: expandir a coleta pras outras 4 faixas de elo (ver
> item 3 abaixo), que segue explicitamente adiado.

1. ~~Qual modelo de IA será o padrão de produção~~ — decidido: Claude
   Haiku 4.5 (`claude-haiku-4-5-20251001`), já implementado em
   `lib/coachAI.ts`.
2. ~~Conteúdo inicial dos arquivos `knowledge/*.json`~~ — feito (30
   conceitos reais, ver seção "BIBLIOTECA DE CONHECIMENTO").
3. Estratégia exata de coleta de dados de jogadores de elite para popular
   `role_benchmarks` (quais regiões, quantas partidas, frequência de
   atualização).
4. ~~Se o onboarding deve permitir revisar/mudar a rota main depois~~ —
   resolvido pela seção 11: mudar de rota/objetivo agora é só usar outra
   conta vinculada (ou re-configurar a mesma, ver item 5).
5. Editar rota/objetivo/tempo de uma conta já vinculada sem precisar
   desvinculá-la e adicionar de novo (hoje só existe "adicionar").
6. Permitir desvincular/remover uma conta de LoL.
7. UI para o usuário dar um apelido customizado a cada conta (o campo
   `apelido` já existe no banco, só falta a tela).
