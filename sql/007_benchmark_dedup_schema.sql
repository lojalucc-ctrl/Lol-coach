-- ============================================================================
-- LoL Coach — Controle de partidas já usadas na coleta de benchmarks
-- ============================================================================
-- Continuação de 001-006. Resolve um risco identificado depois que a
-- coleta de dados de elite (scripts/collect-elite-benchmarks.js) passou a
-- ACUMULAR entre execuções (média ponderada, ver PROJECT_LOG.md): sem
-- isso, rodar o script duas vezes em um intervalo curto poderia contar a
-- MESMA partida de um jogador de elite duas vezes (se ele não tiver
-- jogado nada novo entre as duas execuções), inflando o contador de
-- amostras sem adicionar nenhuma informação nova de verdade.
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-006.

create table public.role_benchmark_matches_used (
  match_id text primary key,
  rota text not null,
  criado_em timestamptz not null default now()
);

comment on table public.role_benchmark_matches_used is 'Registro de quais partidas já contribuíram para role_benchmarks — evita contar a mesma partida duas vezes quando a coleta roda mais de uma vez.';

-- Mesmo padrão de role_benchmarks: dado compartilhado/técnico, não pessoal
-- de ninguém — só acessado via service_role pelo script de coleta, nunca
-- pelo cliente comum. RLS habilitado sem nenhuma policy = acesso negado
-- por padrão para anon/authenticated.
alter table public.role_benchmark_matches_used enable row level security;
