/**
 * Leitura dos benchmarks de elite REAIS, coletados por
 * scripts/collect-elite-benchmarks.js e gravados em `role_benchmarks`
 * (ver sql/005_onboarding_schema.sql e sql/007_benchmark_dedup_schema.sql).
 *
 * Esta é a ÚNICA rota pela qual o app lê essa tabela — ela tem RLS sem
 * nenhuma policy (só acessível via service_role), então mesmo que alguém
 * tentasse consultar direto do navegador, a resposta seria vazia por
 * design. Ver PROJECT_LOG.md ("O APP USAR DADOS REAIS").
 */
import { getSupabaseAdmin } from "./supabaseAdmin";
import type { Role } from "./types";
import { BRACKET_ELO_REFERENCIA, type EliteBenchmarkData } from "./businessRules";

// Abaixo disso, a amostra é pequena demais pra confiar como substituto da
// estimativa — mantém a estimativa em vez de usar um número instável.
const MIN_AMOSTRAS_CONFIAVEL = 15;

interface MetricasMediasRow {
  csMin?: number;
  vision?: number;
  kda?: number;
  killPart?: number;
  deaths?: number;
  amostras?: number;
}

function isUsable(m: MetricasMediasRow | null | undefined): m is Required<MetricasMediasRow> {
  return (
    !!m &&
    typeof m.csMin === "number" &&
    typeof m.vision === "number" &&
    typeof m.kda === "number" &&
    typeof m.killPart === "number" &&
    typeof m.deaths === "number" &&
    typeof m.amostras === "number" &&
    m.amostras >= MIN_AMOSTRAS_CONFIAVEL
  );
}

/**
 * Busca o benchmark de elite real pra uma rota + bracket específico
 * (0=Ferro/Bronze .. 4=Mestre+, ver lib/businessRules.ts::BRACKETS),
 * tentando as fontes em ordem de preferência (BRACKET_ELO_REFERENCIA).
 * Devolve null se não houver nada gravado ainda pra esse bracket, ou se
 * a amostra existente for pequena demais pra confiar — nesses casos o
 * chamador deve continuar usando a estimativa de lib/businessRules.ts
 * (comportamento seguro por padrão).
 */
export async function getEliteBenchmark(role: Role, bracketId: number, client = getSupabaseAdmin()): Promise<EliteBenchmarkData | null> {
  const candidatos = BRACKET_ELO_REFERENCIA[bracketId] ?? [];
  for (const eloReferencia of candidatos) {
    const { data, error } = await client
      .from("role_benchmarks")
      .select("metricas_medias")
      .eq("rota", role)
      .eq("elo_referencia", eloReferencia)
      .single();

    // .single() trata "nenhuma linha encontrada" como erro (comportamento
    // do Supabase) — aqui isso é esperado (a rota simplesmente ainda não
    // foi coletada com essa referência de elo), não logamos como falha
    // real, só seguimos pra próxima fonte/pro fallback de estimativa.
    if (error || !data) {
      continue;
    }

    const metricas = data?.metricas_medias as MetricasMediasRow | undefined;
    if (isUsable(metricas)) {
      return {
        csMin: metricas.csMin,
        vision: metricas.vision,
        kda: metricas.kda,
        killPart: metricas.killPart,
        deaths: metricas.deaths,
        amostras: metricas.amostras,
      };
    }
  }
  return null;
}
