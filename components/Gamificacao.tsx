import { motion } from "framer-motion";
import { METRIC_META } from "../lib/metricMeta";
import type { MetricGap, NormalizedMatch } from "../lib/types";

interface Props {
  gaps: MetricGap[];
  matches: NormalizedMatch[];
}

/**
 * Reaproveita a mesma lógica de streak/autonomia validada no mini-simulador
 * HTML. Os badges entram com um "pop" (scale spring) — imita a sensação de
 * desbloquear uma conquista, sem exagerar (nada de confete: o objetivo é
 * reforço positivo sutil, consistente com White Hat > Black Hat, seção 9
 * do documento de planejamento).
 */
export default function Gamificacao({ gaps, matches }: Props) {
  const topGap = [...gaps].sort((a, b) => b.gapPct - a.gapPct)[0];

  let streak = 0;
  if (topGap) {
    for (let i = matches.length - 1; i >= 0; i--) {
      const value = matches[i][topGap.metric];
      if (value >= topGap.target * 0.95) streak++;
      else break;
    }
  }

  const bestMetric = [...gaps].sort((a, b) => a.actual / a.target - b.actual / b.target).reverse()[0];
  const autonomyMsg =
    bestMetric && bestMetric.actual >= bestMetric.target
      ? `Sua ${METRIC_META[bestMetric.metric].label.toLowerCase()} está no nível do próximo elo — isso é resultado direto do seu próprio jogo, não depende do seu time.`
      : "Cada CS, cada sentinela e cada posicionamento em luta dependem só de você — o resto do time entra depois. Foque no que está sob seu controle.";

  return (
    <div>
      <motion.div
        className="streak"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
      >
        {streak > 0 ? (
          <>
            <span className="flame">🔥</span>
            <span>
              {streak} partida{streak > 1 ? "s" : ""} seguida{streak > 1 ? "s" : ""} batendo a
              meta principal
            </span>
          </>
        ) : (
          <>
            <span className="flame">🎯</span>
            <span>
              Comece uma sequência batendo a meta de{" "}
              {topGap ? METRIC_META[topGap.metric].label.toLowerCase() : "farm"} na próxima
              partida
            </span>
          </>
        )}
      </motion.div>
      <div className="badge-row">
        {gaps.map((g, i) => (
          <motion.span
            className="badge"
            key={g.metric}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 + i * 0.08, type: "spring", stiffness: 320, damping: 16 }}
            whileHover={{ scale: 1.08 }}
          >
            {g.gapPct <= 0.08 ? `✅ ${METRIC_META[g.metric].label} em dia` : `🎯 Meta: ${METRIC_META[g.metric].label}`}
          </motion.span>
        ))}
      </div>
      <motion.div
        className="autonomy-msg"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        {autonomyMsg}
      </motion.div>
    </div>
  );
}
