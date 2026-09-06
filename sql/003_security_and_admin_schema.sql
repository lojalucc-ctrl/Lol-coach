-- ============================================================================
-- LoL Coach — Logs de segurança e painel do dono
-- ============================================================================
-- Continuação de 001_schema.sql e 002_match_data_schema.sql.

-- ----------------------------------------------------------------------------
-- 1. profiles.is_admin — quem pode ver o painel de administração
-- ----------------------------------------------------------------------------
-- Só é definido manualmente por você, direto no Table Editor do Supabase
-- (não existe nenhuma rota de API que deixe alguém virar admin sozinho —
-- isso é proposital: a única forma de conceder acesso de dono é você
-- mesmo, com acesso direto ao banco).
alter table public.profiles add column is_admin boolean not null default false;

-- ----------------------------------------------------------------------------
-- 2. security_events — trilha de auditoria de eventos sensíveis
-- ----------------------------------------------------------------------------
create table public.security_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null, -- ex.: 'login_success', 'login_failed', 'signup_success', 'csrf_rejected'
  user_id uuid references public.profiles(id) on delete set null,
  email text, -- guardado separado do user_id porque em falhas de login o
              -- usuário pode nem existir; útil para investigar sem precisar de join
  ip text,
  user_agent text,
  metadata jsonb, -- detalhes extras específicos de cada tipo de evento
  created_at timestamptz not null default now()
);

create index security_events_created_at_idx on public.security_events (created_at desc);
create index security_events_type_idx on public.security_events (event_type, created_at desc);

alter table public.security_events enable row level security;

-- Ninguém acessa esta tabela via cliente comum (nem o próprio dono) — toda
-- leitura/escrita passa pela service_role key nas API Routes
-- (lib/securityLog.ts, pages/api/admin/*.ts), que ignora RLS por natureza.
-- Isso é proposital: não existe policy de SELECT/INSERT aqui de propósito,
-- então mesmo que a anon key vaze, ninguém lê os logs por fora da aplicação.
