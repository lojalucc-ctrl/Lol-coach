/**
 * Camada estatística (determinística, sem IA) — ver REFACTOR_PLAN.md,
 * seção 5 ("Camada estatística vs. camada de IA") e seção 7 (Etapas 4 e 5).
 *
 * AINDA NÃO IMPLEMENTADO DE PROPÓSITO: este módulo é a "estrutura pronta
 * para receber" a próxima fase do trabalho, combinada explicitamente com o
 * usuário como etapa separada desta refatoração:
 *   1. Segmentar métricas de partida por fase de jogo (0-10min, 10-20min,
 *      20min+) — hoje `computeMatchMetrics` (lib/riotApi.ts) só calcula
 *      médias da partida inteira; segmentar por fase exige processar o
 *      timeline da partida (endpoint da Riot ainda não consumido no
 *      projeto).
 *   2. Popular `public.role_benchmarks` (sql/005_onboarding_schema.sql)
 *      com dados agregados de jogadores Challenger/Grão-Mestre/Mestre.
 *   3. Comparar as métricas do usuário contra esses benchmarks (percentil/
 *      gap), reaproveitando o mesmo princípio já usado em
 *      businessRules.ts::buildGaps, só que com granularidade por fase.
 *
 * As assinaturas abaixo documentam o contrato esperado por quem for
 * implementar isso, para não ter que redesenhar a interface do zero.
 */
import type { PhaseMetrics, RoleBenchmarkMetrics, Role } from "./types";

export class NotImplementedError extends Error {
  constructor(feature: string) {
    super(`${feature} ainda não foi implementado — faz parte da próxima fase do projeto (ver REFACTOR_PLAN.md).`);
  }
}

/**
 * Deve dividir uma partida em janelas de tempo (0-10min, 10-20min, 20min+)
 * e calcular PhaseMetrics para cada uma, usando o timeline da partida
 * (endpoint da Riot: /lol/match/v5/matches/{matchId}/timeline).
 */
export function computePhaseMetrics(_matchTimelineJson: unknown, _puuid: string): {
  fase0a10: PhaseMetrics;
  fase10a20: PhaseMetrics;
  fase20mais: PhaseMetrics;
} {
  throw new NotImplementedError("computePhaseMetrics");
}

/**
 * Deve comparar as métricas por fase do usuário com o benchmark de elite
 * da mesma rota (public.role_benchmarks), devolvendo o gap percentual por
 * fase e por métrica — a granularidade que falta hoje no
 * businessRules.ts::buildGaps (que só compara a média da partida inteira).
 */
export function compareToRoleBenchmark(
  _userMetrics: { fase0a10: PhaseMetrics; fase10a20: PhaseMetrics; fase20mais: PhaseMetrics },
  _benchmark: RoleBenchmarkMetrics,
  _role: Role
): unknown {
  throw new NotImplementedError("compareToRoleBenchmark");
}
