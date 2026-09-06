import { METRIC_META } from "../lib/metricMeta";
import type { TrainingPlanItem } from "../lib/types";

interface Props {
  plan: TrainingPlanItem[];
}

export default function PlanoTreino({ plan }: Props) {
  if (plan.length === 0) {
    return (
      <div className="all-good">
        ✓ Todas as métricas já estão dentro do padrão do próximo elo. Foco agora: manter
        consistência e volume de partidas.
      </div>
    );
  }

  return (
    <div>
      {plan.map((item) => {
        const meta = METRIC_META[item.metric];
        const actualStr = meta.pct ? `${Math.round(item.actual * 100)}%` : item.actual.toFixed(meta.fixed);
        const targetStr = meta.pct ? `${Math.round(item.target * 100)}%` : item.target.toFixed(meta.fixed);
        return (
          <div className="plan-card" key={item.metric}>
            <div className="ph">
              <span className="metric-name">{meta.label}</span>
              <span className="metric-vals mono">
                {actualStr} → meta {targetStr}
              </span>
            </div>
            <div className="causa">
              <b>Causa raiz / ação:</b> {item.causa}
            </div>
          </div>
        );
      })}
    </div>
  );
}
