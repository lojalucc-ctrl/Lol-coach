-- ============================================================================
-- LoL Coach — Múltiplas contas de LoL por usuário
-- ============================================================================
-- Continuação de 001-005. Resolve uma lacuna identificada depois do
-- onboarding entrar no ar: o modelo até aqui vinculava 1 conta Riot por
-- usuário direto em `profiles`, então trocar de conta LoL significava
-- perder o histórico/progresso da conta anterior. Agora a conta do LoL
-- Coach (login) pode ter VÁRIAS contas de LoL vinculadas — cada uma com
-- seu próprio histórico de partidas, rota main, objetivo de elo e ritmo de
-- treino — e o usuário alterna entre elas por um seletor no dashboard.
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-005.
-- Esta migration assume que ainda NÃO há dados de produção reais (projeto
-- em desenvolvimento) — mesmo assim, o passo 2 migra qualquer dado
-- existente em vez de simplesmente descartá-lo, por segurança.

-- ----------------------------------------------------------------------------
-- 1. riot_accounts — uma linha por conta de LoL vinculada a um usuário
-- ----------------------------------------------------------------------------
create table public.riot_accounts (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.profiles(id) on delete cascade,

  apelido text,                        -- nome que o usuário dá a essa conta no app (opcional, ex.: "Minha main")
  riot_puuid text not null,
  riot_game_name text not null,
  riot_tag_line text not null,
  riot_region text not null,

  -- Perfil de coaching — agora por CONTA, não por usuário: faz sentido ter
  -- uma conta main Top mirando Diamante e uma conta secundária Suporte
  -- mirando Ouro, por exemplo.
  rota_main text,
  elo_objetivo text,
  tempo_disponivel_min_semana integer,
  ritmo_sugerido_min_semana integer,
  onboarding_completed_em timestamptz,  -- null = essa conta ainda não respondeu rota/objetivo/tempo

  criado_em timestamptz not null default now(),

  -- Uma mesma conta Riot (identificada pelo PUUID) só pode estar vinculada
  -- a UM usuário do LoL Coach de cada vez.
  -- ATENÇÃO: esta restrição foi SUBSTITUÍDA em sql/008_allow_shared_riot_account_schema.sql
  -- por "unique (usuario_id, riot_puuid)" — várias contas do LoL Coach
  -- agora podem vincular a mesma conta de LoL (ver PROJECT_LOG.md).
  -- Mantido aqui só como registro histórico de como o schema nasceu.
  unique (riot_puuid)
);

create index riot_accounts_usuario_idx on public.riot_accounts (usuario_id);

alter table public.riot_accounts enable row level security;

create policy "riot_accounts: usuário só vê as próprias contas"
  on public.riot_accounts for select
  using (auth.uid() = usuario_id);

create policy "riot_accounts: usuário só insere contas para si mesmo"
  on public.riot_accounts for insert
  with check (auth.uid() = usuario_id);

create policy "riot_accounts: usuário só atualiza as próprias contas"
  on public.riot_accounts for update
  using (auth.uid() = usuario_id);

create policy "riot_accounts: usuário só apaga as próprias contas"
  on public.riot_accounts for delete
  using (auth.uid() = usuario_id);

-- ----------------------------------------------------------------------------
-- 2. Migrar qualquer conta já vinculada em `profiles` (modelo de 005)
-- ----------------------------------------------------------------------------
insert into public.riot_accounts (
  usuario_id, riot_puuid, riot_game_name, riot_tag_line, riot_region,
  rota_main, elo_objetivo, tempo_disponivel_min_semana, ritmo_sugerido_min_semana,
  onboarding_completed_em
)
select
  id, riot_puuid, riot_game_name, riot_tag_line, riot_region,
  rota_main, elo_objetivo, tempo_disponivel_min_semana, ritmo_sugerido_min_semana,
  onboarding_completed_em
from public.profiles
where riot_puuid is not null
on conflict (riot_puuid) do nothing;

-- ----------------------------------------------------------------------------
-- 3. profiles — trocar o vínculo direto por um ponteiro pra "conta ativa"
-- ----------------------------------------------------------------------------
alter table public.profiles add column active_riot_account_id uuid references public.riot_accounts(id);

update public.profiles p
set active_riot_account_id = ra.id
from public.riot_accounts ra
where ra.usuario_id = p.id and p.active_riot_account_id is null;

comment on column public.profiles.active_riot_account_id is 'Qual riot_accounts está selecionada no seletor de contas agora. Null = usuário ainda não tem nenhuma conta vinculada.';
comment on column public.profiles.onboarding_completed_em is 'Continua no nível do usuário (não da conta): true assim que ele concluiu o onboarding da PRIMEIRA conta. Contas adicionais usam o mesmo fluxo de perguntas, mas não re-gatilham o onboarding geral.';

-- Os campos abaixo agora vivem em riot_accounts — mantê-los aqui seria
-- redundante e ambíguo num mundo com múltiplas contas.
alter table public.profiles
  drop column riot_game_name,
  drop column riot_tag_line,
  drop column riot_region,
  drop column riot_puuid,
  drop column rota_main,
  drop column elo_objetivo,
  drop column tempo_disponivel_min_semana,
  drop column ritmo_sugerido_min_semana;

-- ----------------------------------------------------------------------------
-- 4. partidas — cada partida pertence a uma CONTA, não só a um usuário
-- ----------------------------------------------------------------------------
alter table public.partidas add column riot_account_id uuid references public.riot_accounts(id) on delete cascade;

update public.partidas p
set riot_account_id = ra.id
from public.riot_accounts ra
where ra.usuario_id = p.usuario_id and p.riot_account_id is null;

-- A unicidade antiga era por (usuario_id, riot_match_id); duas contas do
-- mesmo usuário poderiam colidir se estivessem na mesma partida (ex.: duo
-- com a própria conta secundária). O nome abaixo é o padrão que o Postgres
-- gera para "unique (usuario_id, riot_match_id)" sem nome explícito — se
-- você nomeou a constraint diferente ao rodar 002, ajuste antes de rodar.
alter table public.partidas drop constraint if exists partidas_usuario_id_riot_match_id_key;
alter table public.partidas add constraint partidas_conta_partida_key unique (riot_account_id, riot_match_id);

create index partidas_conta_data_idx on public.partidas (riot_account_id, data_partida desc);
