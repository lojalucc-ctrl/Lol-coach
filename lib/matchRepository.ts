/**
 * Persistência de partidas na tabela `partidas` (ver sql/002_match_data_schema.sql
 * e sql/006_multi_account_schema.sql). Desde o modelo multi-conta, partidas
 * pertencem a uma `riot_account_id` — o mesmo usuário pode ter partidas de
 * contas diferentes, que nunca se misturam.
 *
 * O cliente Supabase é um parâmetro opcional (em vez de sempre pegar
 * getSupabaseAdmin() por conta própria) só para dar para testar com um
 * cliente falso, sem precisar de rede real.
 *
 * NOTA DE VALIDAÇÃO: a chamada de rede real ao Supabase não pôde ser
 * testada neste ambiente (sem acesso à internet do projeto real). A
 * lógica de transformação de dados (normalizado ↔ formato da tabela) foi
 * testada com um cliente Supabase falso — ver __tests__/matchRepository.test.ts.
 */
import { getSupabaseAdmin } from "./supabaseAdmin";
import type { NormalizedMatch, Role } from "./types";

export interface MatchRow {
  usuario_id: string;
  riot_account_id: string;
  riot_match_id: string;
  data_partida: string;
  duracao_seg: number;
  resultado: boolean;
  campeao: string;
  rota: string;
  cs_por_min: number;
  vision_score: number;
  kda: number;
  kill_participation: number;
  mortes: number;
  abates: number;
  assistencias: number;
}

export function matchToRow(userId: string, riotAccountId: string, m: NormalizedMatch): MatchRow {
  return {
    usuario_id: userId,
    riot_account_id: riotAccountId,
    riot_match_id: m.matchId,
    data_partida: m.date,
    duracao_seg: m.durationSec,
    resultado: m.win,
    campeao: m.champion,
    rota: m.role,
    cs_por_min: m.csMin,
    vision_score: m.vision,
    kda: m.kda,
    kill_participation: m.killPart,
    mortes: m.deaths,
    abates: m.kills,
    assistencias: m.assists,
  };
}

export function rowToMatch(row: any): NormalizedMatch {
  return {
    matchId: row.riot_match_id,
    date: row.data_partida,
    durationSec: row.duracao_seg,
    win: row.resultado,
    champion: row.campeao,
    role: row.rota as Role,
    csMin: Number(row.cs_por_min),
    vision: Number(row.vision_score),
    kda: Number(row.kda),
    killPart: Number(row.kill_participation),
    deaths: row.mortes,
    kills: row.abates,
    assists: row.assistencias,
  };
}

/**
 * Salva partidas novas — usa upsert com a chave (riot_account_id,
 * riot_match_id) para nunca duplicar a mesma partida se o usuário analisar
 * de novo. A chave é por CONTA, não por usuário: assim, se duas contas do
 * mesmo usuário estiverem na mesma partida (ex.: duo com a própria conta
 * secundária), as duas linhas são salvas — cada conta vê a partida do seu
 * próprio ponto de vista.
 *
 * Propositalmente NÃO lança erro se a gravação falhar: o usuário já recebeu
 * os dados na tela (a análise em si não depende do banco); perder o
 * histórico de uma partida é bem menos grave do que fazer a análise
 * inteira falhar por um problema de escrita no Supabase.
 */
export async function saveMatches(
  userId: string,
  riotAccountId: string,
  matches: NormalizedMatch[],
  client = getSupabaseAdmin()
): Promise<{ saved: boolean; error?: string }> {
  if (matches.length === 0) return { saved: true };

  const rows = matches.map((m) => matchToRow(userId, riotAccountId, m));

  const { error } = await client
    .from("partidas")
    .upsert(rows, { onConflict: "riot_account_id,riot_match_id" });

  if (error) {
    return { saved: false, error: error.message ?? String(error) };
  }
  return { saved: true };
}

/** Lê partidas já salvas de uma conta específica, sem consultar a Riot API
 * de novo. */
export async function getSavedMatches(
  riotAccountId: string,
  limit: number = 50,
  client = getSupabaseAdmin()
): Promise<NormalizedMatch[]> {
  const { data, error } = await client
    .from("partidas")
    .select("*")
    .eq("riot_account_id", riotAccountId)
    .order("data_partida", { ascending: true })
    .limit(limit);

  if (error || !data) return [];
  return data.map(rowToMatch);
}
