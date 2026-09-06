-- ============================================================================
-- LoL Coach — Rastreamento de tokens/custo da camada de IA
-- ============================================================================
-- Continuação de 001-008. Permite mostrar gastos reais de uso da IA
-- (Anthropic) no painel de admin — ver PROJECT_LOG.md ("GASTOS DE IA NO
-- PAINEL DE ADMIN").
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-008.

alter table public.coach_sessions
  add column input_tokens integer,
  add column output_tokens integer,
  -- Custo estimado em dólares, calculado e GRAVADO no momento da chamada
  -- (não recalculado depois) — assim o histórico continua correto mesmo
  -- se o preço por token da Anthropic mudar no futuro.
  add column custo_usd_estimado numeric(10, 6);

comment on column public.coach_sessions.input_tokens is 'Tokens de entrada consumidos nessa chamada (inclui o prompt de sistema).';
comment on column public.coach_sessions.output_tokens is 'Tokens de saída (a resposta gerada pela IA).';
comment on column public.coach_sessions.custo_usd_estimado is 'Custo estimado em USD no momento da chamada, calculado com o preço do modelo vigente naquela data — não é recalculado retroativamente se o preço mudar depois.';

create index coach_sessions_criado_em_idx on public.coach_sessions (criado_em desc);
