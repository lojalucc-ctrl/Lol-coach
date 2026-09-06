import { motion } from "framer-motion";
import { METRIC_META } from "../lib/metricMeta";
import type { MetricGap } from "../lib/types";

interface Props {
  gaps: MetricGap[];
}

/**
 * Uma barra por métrica, comparando o valor real do jogador com a meta do
 * próximo elo. A barra enche do zero até o valor real ao montar (Framer
 * Motion), reforçando a sensação de progresso — o shimmer (globals.css)
 * roda por cima continuamente, como um brilho de "energia".
 */
export default function MetricBars({ gaps }: Props) {
  return (
    <div className="metric-bars">
      {gaps.map((g, i) => {
        const meta = METRIC_META[g.metric];
        const pct = Math.min(100, (g.actual / g.target) * 100);
        const cls = pct >= 100 ? "ok" : pct >= 80 ? "warn" : "bad";
        const actualStr = meta.pct ? `${Math.round(g.actual * 100)}%` : g.actual.toFixed(meta.fixed);
        const targetStr = meta.pct ? `${Math.round(g.target * 100)}%` : g.target.toFixed(meta.fixed);
        return (
          <motion.div
            className="metric-bar-row"
            key={g.metric}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
          >
            <div className="mb-top">
              <span className="name">{meta.label}</span>
              <span className="val mono">
                {actualStr} / meta {targetStr}
                {meta.unit && !meta.pct ? meta.unit : ""}
              </span>
            </div>
            <div className="mb-track">
              <motion.div
                className={`mb-fill ${cls}`}
                initial={{ width: "0%" }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.9, delay: 0.15 + i * 0.06, ease: "easeOut" }}
              />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
