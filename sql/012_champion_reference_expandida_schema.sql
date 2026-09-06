-- ============================================================================
-- LoL Coach — Expansão da Referência de Campeões (dado real da planilha)
-- ============================================================================
-- Continuação de 011. A planilha real que o usuário trouxe (compilada de
-- u.gg/mobalytics/lolalytics, patch 2026, elo Esmeralda+) tem MUITO mais
-- estrutura do que a 011 previa — build em etapas separadas (iniciais/
-- core/botas/situacionais), runas completas (árvore+keystone+resto), e
-- classificação de matchup (favorável/desfavorável + quem leva vantagem).
--
-- A tabela 011 estava vazia (documentado lá: "fica vazia até você
-- importar") — por isso alteramos os tipos de coluna direto, sem
-- preocupação de migrar dado existente.
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-011.

alter table public.champion_reference
  drop column if exists pontos_fortes,
  drop column if exists pontos_fracos,
  drop column if exists build_recomendada,
  drop column if exists runas_recomendadas;

alter table public.champion_reference
  add column nome_exibicao text,
  add column titulo text,
  add column rotas text[],
  add column dificuldade text,
  add column tipo_dano text,
  add column classe text,
  add column itens_iniciais jsonb,
  add column itens_core jsonb,
  add column botas text,
  add column itens_situacionais jsonb,
  add column arvore_principal text,
  add column runa_keystone text,
  add column runas_principais_restantes jsonb,
  add column arvore_secundaria text,
  add column runas_secundarias jsonb,
  add column fragmentos jsonb,
  add column pontos_fortes jsonb,
  add column pontos_fracos jsonb,
  add column notas_playstyle text;

-- champion_matchup_notes ganha a classificação favorável/desfavorável
-- (a planilha já traz isso pronto, não precisamos que a IA infira).
alter table public.champion_matchup_notes
  add column quem_leva_vantagem text,
  add column resultado text; -- "Favorável" | "Desfavorável" | outros valores livres da planilha
