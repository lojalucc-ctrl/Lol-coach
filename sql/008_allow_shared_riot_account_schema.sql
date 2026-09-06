-- ============================================================================
-- LoL Coach — Permitir a mesma conta de LoL em vários usuários diferentes
-- ============================================================================
-- Continuação de 001-007. Motivo (ver PROJECT_LOG.md, "MULTIPLOS USUARIOS
-- PODEM VINCULAR A MESMA CONTA DE LOL"): a restrição original de
-- sql/006_multi_account_schema.sql (`unique (riot_puuid)`) impedia que uma
-- conta de LoL fosse vinculada a mais de UM usuário do LoL Coach ao mesmo
-- tempo — problema real: se alguém perde acesso ao e-mail da conta antiga
-- (não consegue recuperar senha), precisa poder criar uma conta nova do
-- zero e vincular a MESMA conta de LoL de novo, sem travar.
--
-- O que muda: a mesma conta de LoL PODE estar vinculada a vários usuários
-- do LoL Coach ao mesmo tempo — cada vínculo é completamente independente
-- (histórico de partidas, rota, objetivo, ritmo — tudo isolado por
-- `riot_accounts.id`, nunca compartilhado entre usuários diferentes,
-- porque `partidas.riot_account_id` já aponta pro vínculo específico, não
-- pro jogador). O que continua proibido: o MESMO usuário vincular a MESMA
-- conta de LoL duas vezes (não faria sentido, criaria duas entradas
-- idênticas no seletor de contas dele).
--
-- IMPORTANTE: rode isto no SQL Editor do Supabase DEPOIS de 001-007.

-- Remove a restrição antiga (impedia até usuários DIFERENTES de vincular
-- a mesma conta). O nome abaixo é o padrão que o Postgres gera para
-- "unique (riot_puuid)" sem nome explícito, definida em 006.
alter table public.riot_accounts drop constraint if exists riot_accounts_riot_puuid_key;

-- Nova restrição: só impede o MESMO usuário de vincular a mesma conta de
-- LoL duas vezes. Usuários diferentes podem ter a mesma conta de LoL cada
-- um a sua vontade.
alter table public.riot_accounts add constraint riot_accounts_usuario_puuid_key unique (usuario_id, riot_puuid);
