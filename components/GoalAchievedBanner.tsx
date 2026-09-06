import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  previousGoalLabel: string;
  newGoalLabel: string;
}

/**
 * Banner de parabenização — aparece quando GET /api/coach/analyze detecta
 * que o jogador alcançou o objetivo de elo que ele mesmo definiu no
 * onboarding (o backend já atualizou o objetivo pro próximo bracket
 * sozinho, ver pages/api/coach/analyze.ts). Dispensável (botão X) pra não
 * ficar poluindo o dashboard depois que o usuário já viu.
 */
export default function GoalAchievedBanner({ previousGoalLabel, newGoalLabel }: Props) {
  const [dismissed, setDismissed] = useState(false);

  return (
    <AnimatePresence>
      {!dismissed && (
        <motion.div
          className="card"
          initial={{ opacity: 0, y: -12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.98 }}
          transition={{ duration: 0.4 }}
          style={{
            background: "linear-gradient(145deg, #3a3220, #20200f)",
            border: "1px solid var(--gold)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 22, marginBottom: 4 }}>🏆 Parabéns, você chegou lá!</div>
            <p className="text-sm text-text-dim">
              Você alcançou <b style={{ color: "var(--gold-bright)" }}>{previousGoalLabel}</b> — o objetivo que você
              mesmo definiu. Atualizamos sua meta automaticamente para{" "}
              <b style={{ color: "var(--gold-bright)" }}>{newGoalLabel}</b>, e seu plano de treino já reflete isso.
            </p>
          </div>
          <button className="icon-btn" title="Dispensar" onClick={() => setDismissed(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
