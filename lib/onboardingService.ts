/**
 * Regras de negócio do onboarding — módulo puro (sem I/O), no mesmo
 * espírito de businessRules.ts: dá para testar sem mockar banco, sessão
 * ou rede.
 *
 * Duas responsabilidades, ambas decisões já registradas em PROJECT_LOG.md:
 *
 * 1. calcularRitmoSaudavel — o usuário informa quanto tempo TEM disponível,
 *    mas o sistema não aceita esse número literalmente: calcula um ritmo
 *    sustentável, para o usuário não se cansar e desistir do produto
 *    (ver "ONBOARDING - PERGUNTA 4 CONFIRMADA + REGRA DE NEGOCIO").
 *
 * 2. buildOnboardingFlash — monta os dados da sequência de "flashes" (elo,
 *    rotas mais jogadas, campeões mais jogados, insight) que revelam valor
 *    ao usuário logo após conectar a conta Riot (ver "ONBOARDING - EXPERIENCIA
 *    DE UI/UX"). Reaproveita businessRules.ts em vez de recalcular por
 *    conta própria — mesma fonte de verdade do dashboard.
 */
import { getBenchmark, getNextBenchmark, aggregate, buildGaps } from "./businessRules";
import { tierLabel } from "./metricMeta";
import type { NormalizedMatch, RankInfo, Role, OnboardingFlashData } from "./types";

// ----------------------------------------------------------------------------
// 1. Ritmo de treino saudável
// ----------------------------------------------------------------------------

const RITMO_MIN_MIN_SEMANA = 60; // 1h/semana — abaixo disso não há treino estruturado possível
const RITMO_MAX_MIN_SEMANA = 600; // 10h/semana — teto saudável mesmo se o usuário disser ter muito mais tempo
const FATOR_FOLGA = 0.8; // 80% do tempo informado vira ritmo sugerido; o resto fica de folga/descanso

/**
 * Calcula o ritmo de treino recomendado a partir do tempo que o usuário
 * DISSE ter disponível — nunca devolve o valor literal sem ajuste.
 * Propositalmente conservador: mais barato perder um pouco de volume de
 * treino do que perder o usuário por cansaço/burnout.
 */
export function calcularRitmoSaudavel(tempoInformadoMinSemana: number): number {
  const bruto = Math.round(tempoInformadoMinSemana * FATOR_FOLGA);
  return Math.min(RITMO_MAX_MIN_SEMANA, Math.max(RITMO_MIN_MIN_SEMANA, bruto));
}

// ----------------------------------------------------------------------------
// 2. Flashes de revelação de dados
// ----------------------------------------------------------------------------

export function topByFrequency<T extends string>(items: T[], max: number): { value: T; count: number }[] {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, max);
}

/**
 * Gera uma frase de insight comparando a métrica com maior distância do
 * usuário para o PRÓXIMO elo (mesma lógica de "prioridade" de
 * businessRules.buildGaps, só que resumida em uma frase, para o momento de
 * impacto do onboarding — não para o plano de treino completo).
 */
function buildInsightSentence(matches: NormalizedMatch[], tier: string): string {
  if (matches.length === 0) {
    return "Assim que você tiver partidas ranqueadas, vamos calcular exatamente o que priorizar para subir de elo.";
  }

  const roleCounts = topByFrequency(matches.map((m) => m.role), 1);
  const mainRole = (roleCounts[0]?.value ?? "MIDDLE") as Role;
  const agg = aggregate(matches);
  const nextBracket = getNextBenchmark(tier);
  const gaps = buildGaps(agg, nextBracket, mainRole);
  const topGap = gaps.filter((g) => g.gapPct > 0).sort((a, b) => b.gapPct - a.gapPct)[0];

  if (!topGap) {
    return `Suas métricas já batem a média de ${nextBracket.label} — a partir daqui, o foco é consistência e volume de partidas.`;
  }

  const metricLabels: Record<string, string> = {
    csMin: "CS por minuto",
    vision: "pontuação de visão",
    kda: "KDA",
    killPart: "participação em abates",
  };
  const metricLabel = metricLabels[topGap.metric] ?? topGap.metric;

  return `De acordo com seus dados, seu maior gargalo hoje é ${metricLabel} — você está ${Math.round(
    topGap.gapPct
  )}% abaixo da média de ${nextBracket.label}. É por aí que vamos começar.`;
}

export function buildOnboardingFlash(rank: RankInfo | null, matches: NormalizedMatch[]): OnboardingFlashData {
  const tier = rank?.tier ?? "IRON";
  const eloLabel = rank ? `${tierLabel(rank.tier)} ${rank.division}`.trim() : "Sem elo (Solo/Duo)";

  const topRoles = topByFrequency(matches.map((m) => m.role), 3).map((r) => ({ role: r.value, count: r.count }));
  const topChampions = topByFrequency(matches.map((m) => m.champion), 3).map((c) => ({
    champion: c.value,
    count: c.count,
  }));

  const insight = buildInsightSentence(matches, tier);

  return { eloLabel, tier: rank?.tier ?? null, topRoles, topChampions, insight };
}
