-- ============================================================================
-- LoL Coach — Referência de Campeões (pra IA de partida ao vivo)
-- ============================================================================
-- Continuação de 001-010. Guarda um resumo por campeão (pontos fortes/
-- fracos, build/runas recomendadas, estilo de jogo) — alimenta o
-- /api/coach/pregame e /api/coach/checkin (ver PROJECT_LOG.md,
-- "INTELIGÊNCIA DE PARTIDA AO VIVO").
--
-- IMPORTANTE: esta tabela fica VAZIA até você importar os dados —
-- decisão explícita do usuário: em vez de nós gerarmos isso com IA+
-- pesquisa, ele vai montar uma planilha em outra conversa e importar
-- aqui. Ver scripts/import-champion-reference.js pro script de import.
-- Enquanto a tabela estiver vazia, a IA de partida ao vivo funciona
-- normalmente, só usando o conhecimento geral dela (sem o reforço da
-- nossa referência) — nunca quebra por falta de dado.
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-010.

create table public.champion_reference (
  id uuid primary key default gen_random_uuid(),
  -- Nome EXATO como a Riot usa (bate com o campo championName da Live
  -- Client Data API e com o Data Dragon) — ex.: "MonkeyKing" pro Wukong,
  -- não "Wukong". Isso importa pro match funcionar na hora da partida.
  campeao text not null unique,
  pontos_fortes text,
  pontos_fracos text,
  -- Descrição livre do timing de força (ex.: "forte do nível 1 ao 6,
  -- perde força relativa depois disso até o 3º item").
  curva_de_poder text,
  -- Build recomendada, em ordem — array de nomes de item (bate com
  -- Data Dragon), não ID numérico, pra ficar legível/editável na planilha.
  build_recomendada jsonb,
  -- Runas recomendadas — estrutura livre (chave/valor), já que runas têm
  -- hierarquia (árvore primária/secundária/estatísticas).
  runas_recomendadas jsonb,
  atualizado_em timestamptz not null default now()
);

-- Notas de matchup específicas (campeão x adversário) — tabela separada
-- porque é N×N, a maioria das combinações não vai ter linha preenchida
-- (só as mais relevantes/comuns), diferente de champion_reference que
-- tem no máximo 1 linha por campeão.
create table public.champion_matchup_notes (
  id uuid primary key default gen_random_uuid(),
  campeao text not null,
  adversario text not null,
  -- Nulo = vale pra qualquer rota; preenchido = só quando os dois estão
  -- na mesma rota específica (o mesmo campeão pode ter matchup diferente
  -- em rotas diferentes, ex.: Vladimir mid vs Vladimir top).
  rota text,
  notas text not null,
  atualizado_em timestamptz not null default now(),
  unique (campeao, adversario, rota)
);

create index champion_matchup_notes_lookup_idx on public.champion_matchup_notes (campeao, adversario);
