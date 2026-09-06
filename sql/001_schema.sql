-- ============================================================================
-- LoL Coach — Schema de autenticação e controle de acesso por plano
-- ============================================================================
-- Este arquivo assume que o Supabase Auth já está habilitado no projeto
-- (é o padrão em qualquer projeto novo do Supabase). Ele NÃO cria a tabela
-- de usuários/credenciais — isso é responsabilidade do Supabase Auth
-- (schema auth.users), que já cuida de hashing de senha, verificação de
-- e-mail e emissão de sessão (JWT). Aqui só criamos a camada de dados
-- PRÓPRIA do produto, vinculada a esse usuário.

-- ----------------------------------------------------------------------------
-- 1. Enum de plano
-- ----------------------------------------------------------------------------
create type public.plan_type as enum ('free', 'paid');

-- ----------------------------------------------------------------------------
-- 2. Tabela profiles — vinculada 1:1 a auth.users
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  riot_game_name text,
  riot_tag_line text,
  riot_region text,
  plan public.plan_type not null default 'free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Dados do produto por usuário (elo, plano). Credenciais ficam em auth.users, gerenciadas pelo Supabase Auth.';

-- ----------------------------------------------------------------------------
-- 3. Trigger: cria a linha em profiles automaticamente no cadastro
-- ----------------------------------------------------------------------------
-- Isso é o que garante que TODO usuário cadastrado via Supabase Auth já
-- nasce com plan='free' sem precisar de uma segunda chamada da aplicação
-- (elimina o risco de um usuário existir em auth.users sem profile).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, plan)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    'free'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 4. Row Level Security — cada usuário só acessa a própria linha
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles: usuário lê o próprio perfil"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles: usuário atualiza o próprio perfil"
  on public.profiles for update
  using (auth.uid() = id);

-- Não existe policy de INSERT/DELETE para o usuário comum: a criação do
-- profile é feita só pelo trigger (com privilégio de security definer) e a
-- exclusão de conta é um fluxo administrativo à parte, fora deste MVP.

-- ----------------------------------------------------------------------------
-- 5. Exemplo de como as tabelas de produto (seção 5.4 do documento de
--    planejamento) devem repetir esse mesmo padrão de RLS.
--    Descomente/adapte quando essas tabelas forem criadas.
-- ----------------------------------------------------------------------------
-- alter table public.partidas enable row level security;
-- create policy "partidas: usuário só vê as próprias partidas"
--   on public.partidas for select
--   using (auth.uid() = usuario_id);
-- create policy "partidas: usuário só insere partidas para si mesmo"
--   on public.partidas for insert
--   with check (auth.uid() = usuario_id);
