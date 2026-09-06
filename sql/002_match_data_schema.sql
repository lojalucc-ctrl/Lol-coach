-- ============================================================================
-- LoL Coach — Tabelas de dados do produto (Trilha de Elo)
-- ============================================================================
-- Continuação de 001_schema.sql. Este arquivo cria as tabelas do diagrama
-- ER do documento de planejamento (seção 5.4) que ainda não existiam:
-- partidas, trilha_elo, plano_treino, progresso_historico.
--
-- Diferença prática do diagrama original: "partidas" e "metricas_calculadas"
-- viraram uma tabela só aqui — o motor de cálculo já produz os dois juntos
-- (lib/riotApi.ts::computeMatchMetrics), então não há uma etapa intermediária
-- que justifique separar em duas tabelas por enquanto.
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de já ter rodado
-- 001_schema.sql (esta depende da tabela public.profiles existir).

-- ----------------------------------------------------------------------------
-- 1. partidas — uma linha por partida analisada, por usuário
-- ----------------------------------------------------------------------------
create table public.partidas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  riot_match_id text not null,
  data_partida timestamptz not null,
  duracao_seg integer not null,
  resultado boolean not null, -- true = vitória
  campeao text not null,
  rota text not null, -- TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY
  cs_por_min numeric not null,
  vision_score numeric not null,
  kda numeric not null,
  kill_participation numeric not null, -- 0-1
  mortes integer not null,
  abates integer not null,
  assistencias integer not null,
  criado_em timestamptz not null default now(),

  -- evita duplicar a mesma partida se o usuário analisar de novo
  unique (usuario_id, riot_match_id)
);

create index partidas_usuario_data_idx on public.partidas (usuario_id, data_partida desc);

alter table public.partidas enable row level security;

create policy "partidas: usuário só vê as próprias partidas"
  on public.partidas for select
  using (auth.uid() = usuario_id);

create policy "partidas: usuário só insere partidas para si mesmo"
  on public.partidas for insert
  with check (auth.uid() = usuario_id);

-- ----------------------------------------------------------------------------
-- 2. trilha_elo — snapshot da comparação com o próximo elo, por cálculo
-- ----------------------------------------------------------------------------
create table public.trilha_elo (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  elo_origem text not null,
  elo_destino text not null,
  metricas_prioritarias jsonb not null, -- array de MetricGap (ver lib/types.ts)
  data_calculo timestamptz not null default now()
);

create index trilha_elo_usuario_idx on public.trilha_elo (usuario_id, data_calculo desc);

alter table public.trilha_elo enable row level security;

create policy "trilha_elo: usuário só vê a própria trilha"
  on public.trilha_elo for select
  using (auth.uid() = usuario_id);

create policy "trilha_elo: usuário só insere a própria trilha"
  on public.trilha_elo for insert
  with check (auth.uid() = usuario_id);

-- ----------------------------------------------------------------------------
-- 3. plano_treino — metas semanais priorizadas, com causa raiz
-- ----------------------------------------------------------------------------
create type public.plano_treino_status as enum ('em_andamento', 'concluida', 'ajustada');

create table public.plano_treino (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  metrica text not null,
  meta_valor numeric not null,
  valor_atual numeric not null,
  semana_referencia date not null, -- segunda-feira da semana de referência
  status public.plano_treino_status not null default 'em_andamento',
  causa_raiz_ajuste text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index plano_treino_usuario_semana_idx on public.plano_treino (usuario_id, semana_referencia desc);

alter table public.plano_treino enable row level security;

create policy "plano_treino: usuário só vê o próprio plano"
  on public.plano_treino for select
  using (auth.uid() = usuario_id);

create policy "plano_treino: usuário só insere o próprio plano"
  on public.plano_treino for insert
  with check (auth.uid() = usuario_id);

create policy "plano_treino: usuário só atualiza o próprio plano"
  on public.plano_treino for update
  using (auth.uid() = usuario_id);

-- ----------------------------------------------------------------------------
-- 4. progresso_historico — série temporal simples, métrica a métrica
-- ----------------------------------------------------------------------------
-- Alimenta a "linha do tempo emocional de evolução" (seção 9.2 do documento
-- de planejamento) — marcos e mensagens de reconhecimento se apoiam nesta
-- tabela para saber "há quanto tempo" e "quanto melhorou".
create table public.progresso_historico (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  metrica text not null,
  valor_real numeric not null,
  data timestamptz not null default now()
);

create index progresso_historico_usuario_metrica_idx on public.progresso_historico (usuario_id, metrica, data desc);

alter table public.progresso_historico enable row level security;

create policy "progresso_historico: usuário só vê o próprio progresso"
  on public.progresso_historico for select
  using (auth.uid() = usuario_id);

create policy "progresso_historico: usuário só insere o próprio progresso"
  on public.progresso_historico for insert
  with check (auth.uid() = usuario_id);
