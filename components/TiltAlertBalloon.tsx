import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  streak: number;
}

/**
 * Balão flutuante pulsante — só é renderizado pelo componente pai quando
 * lib/businessRules.ts::detectLosingStreak() detecta uma sequência de
 * derrotas ativa (3+ seguidas, ver TILT_ALERT_THRESHOLD).
 *
 * O popup usa um texto CURTO, escrito especificamente pra esse cartão —
 * não o texto completo de lib/knowledge/macro.json (esse é mais longo,
 * pensado pra dar contexto pra IA, não pra leitura rápida numa tela). São
 * públicos diferentes de propósito: a IA precisa de nuance, o popup
 * precisa ser lido em poucos segundos sem cansar. Sem scroll, sem
 * parágrafo — número grande, 1 frase de porquê, 1 frase de ação.
 *
 * Cor de alerta (laranja/vermelho) de propósito diferente do resto da
 * marca (dourado/teal) — é um aviso, não uma conquista.
 */
export default function TiltAlertBalloon({ streak }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <motion.button
        className="tilt-balloon"
        onClick={() => setOpen(true)}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
        title="Alerta: sequência de derrotas detectada"
      >
        <span className="tilt-balloon-pulse" />
        ⚠️
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div
              className="modal-panel modal-panel-compact"
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="icon-btn tilt-modal-close" onClick={() => setOpen(false)} title="Fechar">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18" />
                  <path d="M6 6l12 12" />
                </svg>
              </button>

              <div className="tilt-modal-streak">
                <span className="tilt-modal-streak-number">{streak}</span>
                <span className="tilt-modal-streak-label">derrotas seguidas</span>
              </div>

              <p className="tilt-modal-line">
                A frustração de perder por fatores fora do seu controle costuma piorar seu próprio jogo na partida seguinte — é isso que vira sequência.
              </p>

              <p className="tilt-modal-line tilt-modal-action">
                💡 Pare de jogar por um tempo antes de continuar — é a recomendação mais forte entre coaches nessa hora.
              </p>

              <button className="btn btn-primary" style={{ marginTop: 18, width: "100%" }} onClick={() => setOpen(false)}>
                Entendi
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
