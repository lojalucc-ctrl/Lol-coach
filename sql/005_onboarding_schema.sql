-- ============================================================================
-- LoL Coach — Onboarding, perfil de coaching e base para IA
-- ============================================================================
-- Continuação de 001-004. Implementa a mudança de arquitetura registrada em
-- PROJECT_LOG.md ("PERFIL UNICO DO USUARIO"): o produto deixa de ser uma
-- ferramenta de busca de QUALQUER jogador e passa a girar em torno da conta
-- Riot vinculada ao próprio usuário logado, coletada uma vez no onboarding.
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-004.

-- ----------------------------------------------------------------------------
-- 1. profiles — novos campos do perfil de coaching
-- ----------------------------------------------------------------------------
-- riot_game_name, riot_tag_line e riot_region JÁ EXISTIAM desde 001_schema.sql
-- (previstos, mas nunca usados de fato pela aplicação até agora — o fluxo
-- antigo sempre pedia o Riot ID de novo a cada análise, sem salvar). Esta
-- migration acrescenta o que falta para o onboarding funcionar de ponta a
-- ponta e para a conta ficar de fato vinculada ao usuário.
alter table public.profiles
  add column riot_puuid text,                        -- cache do PUUID — evita re-resolver o Riot ID a cada análise
  add column rota_main text,                          -- TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY (mesmo domínio de partidas.rota)
  add column elo_objetivo text,                       -- tier-alvo (ex.: "PLATINUM", "DIAMOND", "CHALLENGER")
  add column tempo_disponivel_min_semana integer,      -- resposta literal do usuário (minutos/semana)
  add column ritmo_sugerido_min_semana integer,        -- calculado pelo servidor (lib/onboardingService.ts) — nunca igual ao literal sem revisão
  add column onboarding_completed_em timestamptz;      -- null = ainda não completou o onboarding

comment on column public.profiles.riot_puuid is 'PUUID da Riot, cacheado no onboarding para não precisar re-resolver o Riot ID em toda análise.';
comment on column public.profiles.rota_main is 'Rota que o usuário escolheu como principal no onboarding (pergunta 2).';
comment on column public.profiles.elo_objetivo is 'Tier que o usuário deseja alcançar (pergunta 3) — não é o elo atual, esse vem sempre calculado via Riot API.';
comment on column public.profiles.tempo_disponivel_min_semana is 'Tempo que o usuário DISSE ter disponível por semana, em minutos (pergunta 4, resposta literal).';
comment on column public.profiles.ritmo_sugerido_min_semana is 'Ritmo de treino REALMENTE recomendado, calculado a partir do tempo informado (ver lib/onboardingService.ts::calcularRitmoSaudavel) — propositalmente pode ser menor que o literal, para não incentivar burnout.';
comment on column public.profiles.onboarding_completed_em is 'Quando o onboarding foi concluído. NULL = usuário deve ser redirecionado para /onboarding antes de ver o dashboard.';

-- ----------------------------------------------------------------------------
-- 2. role_benchmarks — métricas agregadas de jogadores de elite, por rota
-- ----------------------------------------------------------------------------
-- Alimenta a "camada estatística" (comparação usuário vs. elite) descrita no
-- REFACTOR_PLAN.md, seção 5. Ainda NÃO é populada por este projeto — a
-- coleta de dados de Challenger/Grão-Mestre/Mestre é a próxima fase do
-- trabalho (alimentação de dados). Esta tabela só garante que a estrutura
-- já existe para receber esses dados quando a coleta for implementada.
create table public.role_benchmarks (
  id uuid primary key default gen_random_uuid(),
  rota text not null,                  -- TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY
  elo_referencia text not null,        -- ex.: "CHALLENGER", "GRANDMASTER_MASTER"
  metricas_medias jsonb not null,      -- métricas segmentadas por fase (ver REFACTOR_PLAN.md seção 5)
  patch_version text,                  -- versão do patch a que esses dados se referem
  atualizado_em timestamptz not null default now(),

  unique (rota, elo_referencia)
);

comment on table public.role_benchmarks is 'Métricas médias de jogadores de elite por rota — base de comparação da camada estatística. Populado por um job futuro, não pela aplicação em tempo real.';

-- Dado de referência compartilhado entre todos os usuários (não é dado
-- pessoal de ninguém) — mesmo padrão de security_events (003): só acessado
-- via service_role nas API Routes, nunca direto pelo cliente. RLS habilitado
-- sem nenhuma policy = acesso negado por padrão para anon/authenticated.
alter table public.role_benchmarks enable row level security;

-- ----------------------------------------------------------------------------
-- 3. coach_sessions — histórico de interações com a camada de IA
-- ----------------------------------------------------------------------------
-- Também ainda não é escrita por nenhum código (a integração com IA é a
-- próxima fase, ver REFACTOR_PLAN.md seção 7) — a tabela só precisa existir
-- desde já para o schema não ficar bloqueando esse trabalho depois.
create table public.coach_sessions (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  dados_estatisticos_entrada jsonb,   -- saída da camada estatística que foi enviada como contexto para a IA
  resposta_ia text,                    -- resposta gerada (explicação + plano de treino)
  modelo_usado text,                   -- ex.: "claude-haiku-4-5-20251001"
  criado_em timestamptz not null default now()
);

create index coach_sessions_usuario_idx on public.coach_sessions (usuario_id, criado_em desc);

alter table public.coach_sessions enable row level security;

create policy "coach_sessions: usuário só vê as próprias sessões"
  on public.coach_sessions for select
  using (auth.uid() = usuario_id);

create policy "coach_sessions: usuário só insere sessões para si mesmo"
  on public.coach_sessions for insert
  with check (auth.uid() = usuario_id);
