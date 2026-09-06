/**
 * Persistência do modelo multi-conta — ver sql/006_multi_account_schema.sql
 * e PROJECT_LOG.md ("MULTIPLAS CONTAS DE LOL POR USUARIO"). Substitui o
 * antigo lib/playerProfileRepository.ts (apagado): antes existia no máximo
 * 1 conta Riot por usuário, guardada em `profiles`; agora cada usuário
 * pode ter várias contas em `riot_accounts`, com um ponteiro em
 * `profiles.active_riot_account_id` indicando qual está selecionada.
 *
 * Mesmo princípio de sempre: cliente Supabase injetável, para testar sem
 * rede real — ver __tests__/riotAccountRepository.test.ts.
 */
import { getSupabaseAdmin } from "./supabaseAdmin";
import type { UserProfile, RiotAccount, Role } from "./types";

// ----------------------------------------------------------------------------
// profiles (perfil de topo — só o ponteiro de conta ativa + flag de onboarding)
// ----------------------------------------------------------------------------

interface ProfileRow {
  id: string;
  active_riot_account_id: string | null;
  onboarding_completed_em: string | null;
}

function rowToUserProfile(row: ProfileRow): UserProfile {
  return {
    userId: row.id,
    activeRiotAccountId: row.active_riot_account_id,
    onboardingCompletedAt: row.onboarding_completed_em,
  };
}

export async function getUserProfile(userId: string, client = getSupabaseAdmin()): Promise<UserProfile | null> {
  const { data, error } = await client
    .from("profiles")
    .select("id, active_riot_account_id, onboarding_completed_em")
    .eq("id", userId)
    .single();
  if (error || !data) return null;
  return rowToUserProfile(data as ProfileRow);
}

export async function isOnboardingComplete(userId: string, client = getSupabaseAdmin()): Promise<boolean> {
  const profile = await getUserProfile(userId, client);
  return Boolean(profile?.onboardingCompletedAt);
}

// ----------------------------------------------------------------------------
// riot_accounts (uma linha por conta de LoL vinculada)
// ----------------------------------------------------------------------------

interface RiotAccountRow {
  id: string;
  usuario_id: string;
  apelido: string | null;
  riot_game_name: string;
  riot_tag_line: string;
  riot_region: string;
  riot_puuid: string;
  rota_main: string | null;
  elo_objetivo: string | null;
  tempo_disponivel_min_semana: number | null;
  ritmo_sugerido_min_semana: number | null;
  onboarding_completed_em: string | null;
  criado_em: string;
}

const ACCOUNT_COLUMNS =
  "id, usuario_id, apelido, riot_game_name, riot_tag_line, riot_region, riot_puuid, rota_main, elo_objetivo, tempo_disponivel_min_semana, ritmo_sugerido_min_semana, onboarding_completed_em, criado_em";

function rowToAccount(row: RiotAccountRow): RiotAccount {
  return {
    id: row.id,
    userId: row.usuario_id,
    apelido: row.apelido,
    riotGameName: row.riot_game_name,
    riotTagLine: row.riot_tag_line,
    riotRegion: row.riot_region,
    riotPuuid: row.riot_puuid,
    mainRole: (row.rota_main as Role | null) ?? null,
    eloObjetivo: row.elo_objetivo,
    tempoDisponivelMinSemana: row.tempo_disponivel_min_semana,
    ritmoSugeridoMinSemana: row.ritmo_sugerido_min_semana,
    onboardingCompletedAt: row.onboarding_completed_em,
    createdAt: row.criado_em,
  };
}

/** Lista todas as contas de LoL vinculadas ao usuário, da mais antiga para a
 * mais nova (ordem estável para o seletor de contas). */
export async function listAccounts(userId: string, client = getSupabaseAdmin()): Promise<RiotAccount[]> {
  const { data, error } = await client
    .from("riot_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("usuario_id", userId)
    .order("criado_em", { ascending: true });
  if (error || !data) return [];
  return (data as RiotAccountRow[]).map(rowToAccount);
}

/** Busca uma conta específica, garantindo que pertence ao usuário (defesa
 * extra além do RLS — este código roda com a service_role key, que ignora
 * RLS). */
export async function getAccount(accountId: string, userId: string, client = getSupabaseAdmin()): Promise<RiotAccount | null> {
  const { data, error } = await client
    .from("riot_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("id", accountId)
    .eq("usuario_id", userId)
    .single();
  if (error || !data) return null;
  return rowToAccount(data as RiotAccountRow);
}

/** Busca a conta ATIVA do usuário (a que aparece selecionada no seletor).
 * Se `active_riot_account_id` ainda não estiver setado por algum motivo
 * (ex.: corrida entre criar a conta e marcar como ativa), cai de volta
 * para a primeira conta cadastrada — nunca deixa o dashboard sem conta se
 * existir pelo menos uma. */
export async function getActiveAccount(userId: string, client = getSupabaseAdmin()): Promise<RiotAccount | null> {
  const profile = await getUserProfile(userId, client);
  if (profile?.activeRiotAccountId) {
    const account = await getAccount(profile.activeRiotAccountId, userId, client);
    if (account) return account;
  }
  const accounts = await listAccounts(userId, client);
  return accounts[0] ?? null;
}

export interface RiotIdentity {
  gameName: string;
  tagLine: string;
  region: string;
  puuid: string;
}

const DUPLICATE_KEY_CODE = "23505"; // violação de unique constraint no Postgres

/** Vincula uma nova conta de LoL ao usuário. Usado tanto no onboarding da
 * primeira conta quanto em "adicionar outra conta" depois — é a mesma
 * ação nos dois casos.
 *
 * Desde sql/008_allow_shared_riot_account_schema.sql, a mesma conta de
 * LoL PODE estar vinculada a vários usuários do LoL Coach diferentes ao
 * mesmo tempo (histórico de cada um continua isolado, ver PROJECT_LOG.md
 * "MULTIPLOS USUARIOS PODEM VINCULAR A MESMA CONTA DE LOL") — o único
 * caso de duplicidade que ainda é bloqueado é o MESMO usuário tentando
 * vincular a MESMA conta de LoL duas vezes. */
export async function addAccount(
  userId: string,
  identity: RiotIdentity,
  client = getSupabaseAdmin()
): Promise<{ ok: true; account: RiotAccount } | { ok: false; error: string; duplicate?: boolean }> {
  const { data, error } = await client
    .from("riot_accounts")
    .insert({
      usuario_id: userId,
      riot_game_name: identity.gameName,
      riot_tag_line: identity.tagLine,
      riot_region: identity.region,
      riot_puuid: identity.puuid,
    })
    .select(ACCOUNT_COLUMNS)
    .single();

  if (error || !data) {
    const duplicate = (error as any)?.code === DUPLICATE_KEY_CODE;
    return {
      ok: false,
      error: duplicate
        ? "Você já tem essa conta de LoL vinculada à sua conta do LoL Coach."
        : error?.message ?? "Erro ao salvar a conta.",
      duplicate,
    };
  }

  return { ok: true, account: rowToAccount(data as RiotAccountRow) };
}

export interface AccountOnboardingCompletion {
  mainRole: Role;
  eloObjetivo: string;
  tempoDisponivelMinSemana: number;
  ritmoSugeridoMinSemana: number;
}

/** Salva rota/objetivo/tempo/ritmo de UMA conta específica, marca essa
 * conta como "onboarding concluído", e a torna a conta ativa (faz sentido:
 * se o usuário acabou de configurar essa conta, é ela que ele quer ver
 * agora). Também marca `profiles.onboarding_completed_em` — só importa na
 * primeira vez (contas seguintes não re-disparam o onboarding geral). */
export async function completeAccountOnboarding(
  accountId: string,
  userId: string,
  input: AccountOnboardingCompletion,
  client = getSupabaseAdmin()
): Promise<{ ok: boolean; error?: string }> {
  const { error: accountError } = await client
    .from("riot_accounts")
    .update({
      rota_main: input.mainRole,
      elo_objetivo: input.eloObjetivo,
      tempo_disponivel_min_semana: input.tempoDisponivelMinSemana,
      ritmo_sugerido_min_semana: input.ritmoSugeridoMinSemana,
      onboarding_completed_em: new Date().toISOString(),
    })
    .eq("id", accountId)
    .eq("usuario_id", userId);

  if (accountError) return { ok: false, error: accountError.message ?? String(accountError) };

  const profile = await getUserProfile(userId, client);
  const { error: profileError } = await client
    .from("profiles")
    .update({
      active_riot_account_id: accountId,
      onboarding_completed_em: profile?.onboardingCompletedAt ?? new Date().toISOString(),
    })
    .eq("id", userId);

  if (profileError) return { ok: false, error: profileError.message ?? String(profileError) };
  return { ok: true };
}

/** Troca a conta ativa do seletor. Confere que a conta pertence ao
 * usuário antes de trocar (nunca deixa apontar pra conta de outra
 * pessoa). */
export async function setActiveAccount(
  userId: string,
  accountId: string,
  client = getSupabaseAdmin()
): Promise<{ ok: boolean; error?: string }> {
  const account = await getAccount(accountId, userId, client);
  if (!account) return { ok: false, error: "Conta não encontrada." };

  const { error } = await client.from("profiles").update({ active_riot_account_id: accountId }).eq("id", userId);
  if (error) return { ok: false, error: error.message ?? String(error) };
  return { ok: true };
}

/** Atualiza só o objetivo de elo de uma conta — usado pela parabenização
 * automática (ver PROJECT_LOG.md, "PARABENIZAÇÃO AUTOMÁTICA AO ALCANÇAR
 * A META"): quando o jogador alcança o objetivo antigo, o app já
 * atualiza sozinho pro próximo, sem precisar passar pelo fluxo completo
 * de onboarding de novo. */
export async function updateEloObjetivo(
  accountId: string,
  userId: string,
  novoEloObjetivo: string,
  client = getSupabaseAdmin()
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await client.from("riot_accounts").update({ elo_objetivo: novoEloObjetivo }).eq("id", accountId).eq("usuario_id", userId);
  if (error) return { ok: false, error: error.message ?? String(error) };
  return { ok: true };
}
