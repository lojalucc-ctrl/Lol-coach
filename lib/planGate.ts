/**
 * Controle de acesso por plano (free vs. pago).
 *
 * Ponto único de verdade sobre "o que cada plano pode fazer" — ver seção
 * 11.5 do documento de planejamento. Qualquer funcionalidade nova que
 * precisar diferenciar free/pago importa este módulo em vez de espalhar
 * a regra pelo código (é o princípio de "encaixe de peças" da seção 11.6:
 * a peça de código nasce isolada, pronta para outras partes do projeto —
 * como o endpoint /api/coach/analyze do painel — chamarem quando existirem).
 */

export type Plan = "free" | "paid";

export interface PlanLimits {
  /** Quantas partidas o motor de comparação pode analisar por vez. */
  maxMatchesToAnalyze: number;
  /** Quantas metas prioritárias aparecem no plano de treino semanal. */
  maxTrainingGoals: number;
  /** Quantos dias de histórico de progresso ficam visíveis. */
  historyDays: number;
  /** Acesso ao coaching por campeão específico (funcionalidade pós-MVP). */
  championCoaching: boolean;
}

const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    maxMatchesToAnalyze: 5,
    maxTrainingGoals: 1,
    historyDays: 7,
    championCoaching: false,
  },
  paid: {
    maxMatchesToAnalyze: 20,
    maxTrainingGoals: 3,
    historyDays: 365,
    championCoaching: true,
  },
};

const DEFAULT_PLAN: Plan = "free";

function isValidPlan(plan: unknown): plan is Plan {
  return plan === "free" || plan === "paid";
}

export function getPlanLimits(plan: unknown): PlanLimits {
  const safePlan = isValidPlan(plan) ? plan : DEFAULT_PLAN;
  return PLAN_LIMITS[safePlan];
}

/**
 * Ajusta uma quantidade solicitada pelo usuário ao teto permitido pelo
 * plano. Ex.: usuário free pede 20 partidas -> a função devolve 5.
 * Nunca deixa passar de 1 (mínimo sensato) nem do teto do plano.
 */
export function clampMatchCount(plan: unknown, requested: number): number {
  const limits = getPlanLimits(plan);
  const safeRequested = Number.isFinite(requested) ? Math.floor(requested) : limits.maxMatchesToAnalyze;
  return Math.min(Math.max(1, safeRequested), limits.maxMatchesToAnalyze);
}

export function clampTrainingGoals(plan: unknown, goals: number): number {
  const limits = getPlanLimits(plan);
  return Math.min(Math.max(0, goals), limits.maxTrainingGoals);
}

export function canAccessChampionCoaching(plan: unknown): boolean {
  return getPlanLimits(plan).championCoaching;
}

export function historyCutoffDate(plan: unknown, now: Date = new Date()): Date {
  const limits = getPlanLimits(plan);
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - limits.historyDays);
  return cutoff;
}
