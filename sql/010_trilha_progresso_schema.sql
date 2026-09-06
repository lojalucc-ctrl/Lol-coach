-- ============================================================================
-- LoL Coach — Progresso da Trilha de Aprendizado
-- ============================================================================
-- Continuação de 001-009. Guarda o progresso do usuário na Trilha de
-- Aprendizado (ver PROJECT_LOG.md, "TRILHA DE APRENDIZADO") — por rota e
-- por nível (1=Fundamentos, 2=Leitura de Jogo, 3=Estratégia, 4=Avançado).
--
-- IMPORTANTE: diferente do protótipo original em React puro (onde o nível
-- só liberava depois de passar no quiz do anterior), aqui TODOS os níveis
-- são sempre acessíveis — o usuário escolhe livremente por onde começar
-- (pedido explícito: jogador avançado não deveria precisar clicar em
-- fundamentos pra chegar no conteúdo avançado). O quiz vira prática
-- opcional de autoavaliação, não trava de acesso — por isso não existe
-- coluna "desbloqueado", só "concluído" (o usuário já viu/já fez o quiz).
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-009.

create table public.trilha_progresso (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  rota text not null check (rota in ('TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY')),
  nivel smallint not null check (nivel between 1 and 4),
  concluido boolean not null default false,
  -- Quantidade de acertos no quiz desse nível, null se ainda não tentou.
  pontuacao_quiz smallint,
  total_perguntas_quiz smallint,
  atualizado_em timestamptz not null default now(),
  unique (usuario_id, rota, nivel)
);

create index trilha_progresso_usuario_idx on public.trilha_progresso (usuario_id, rota);

alter table public.trilha_progresso enable row level security;

create policy "trilha_progresso: usuário só vê o próprio progresso"
  on public.trilha_progresso for select
  using (auth.uid() = usuario_id);

create policy "trilha_progresso: usuário só insere o próprio progresso"
  on public.trilha_progresso for insert
  with check (auth.uid() = usuario_id);

create policy "trilha_progresso: usuário só atualiza o próprio progresso"
  on public.trilha_progresso for update
  using (auth.uid() = usuario_id);
