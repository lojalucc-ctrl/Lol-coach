/**
 * Textos e formatação de exibição — separado de businessRules.ts de
 * propósito: aqui é só "como mostrar", não "como calcular". Se um dia o
 * produto ganhar outro idioma, é só trocar este arquivo.
 */
import type { MetricKey, Role } from "./types";

export interface MetricMeta {
  label: string;
  unit: string;
  fixed: number;
  pct?: boolean;
}

export const METRIC_META: Record<MetricKey, MetricMeta> = {
  csMin: { label: "Farm (CS/min)", unit: "", fixed: 1 },
  vision: { label: "Controle de visão", unit: " pts", fixed: 0 },
  kda: { label: "KDA", unit: "", fixed: 2 },
  killPart: { label: "Participação em abates", unit: "%", fixed: 0, pct: true },
};

const ROLE_LABELS: Record<Role, string> = {
  TOP: "Topo",
  JUNGLE: "Selva",
  MIDDLE: "Meio",
  BOTTOM: "Atirador",
  UTILITY: "Suporte",
};
export function roleLabel(role: Role): string {
  return ROLE_LABELS[role] ?? role;
}

const TIER_LABELS: Record<string, string> = {
  IRON: "Ferro",
  BRONZE: "Bronze",
  SILVER: "Prata",
  GOLD: "Ouro",
  PLATINUM: "Platina",
  EMERALD: "Esmeralda",
  DIAMOND: "Diamante",
  MASTER: "Mestre",
  GRANDMASTER: "Grão-Mestre",
  CHALLENGER: "Desafiante",
};
export function tierLabel(tier: string): string {
  return TIER_LABELS[tier] ?? tier;
}
