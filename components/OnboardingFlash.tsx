import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getRankEmblemUrl, getChampionIconUrl } from "../lib/riotAssets";
import type { OnboardingFlashData } from "../lib/types";

const ROLE_LABELS: Record<string, string> = {
  TOP: "Topo",
  JUNGLE: "Selva",
  MIDDLE: "Meio",
  BOTTOM: "Atirador",
  UTILITY: "Suporte",
};

interface Props {
  flash: OnboardingFlashData;
  ddragonVersion: string;
  onDone: () => void;
}

/**
 * Sequência de "flashes" descrita em PROJECT_LOG.md ("ONBOARDING -
 * EXPERIENCIA DE UI/UX"): revela os dados buscados na Riot API em etapas
 * curtas (elo → rotas → campeões → insight), em vez de tudo de uma vez —
 * pensado para gerar percepção de valor sem cansar o usuário. Avança
 * sozinho, mas o usuário também pode clicar para pular adiante.
 */
export default function OnboardingFlash({ flash, ddragonVersion, onDone }: Props) {
  const totalStages = 4;
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (stage >= totalStages - 1) return;
    // 4s por flash — antes eram 2.2s, rápido demais pra realmente ler
    // (feedback direto do usuário). O último flash (insight, o mais longo)
    // nem entra aqui — ele já espera clique manual, não avança sozinho.
    const id = setTimeout(() => setStage((s) => s + 1), 4000);
    return () => clearTimeout(id);
  }, [stage]);

  function handleNext() {
    if (stage < totalStages - 1) setStage((s) => s + 1);
    else onDone();
  }

  return (
    <div className="card">
      <div className="onboarding-progress">
        {Array.from({ length: totalStages }).map((_, i) => (
          <span key={i} className={`onboarding-progress-dot ${i < stage ? "done" : i === stage ? "active" : ""}`} />
        ))}
      </div>

      <AnimatePresence mode="wait">
        {stage === 0 && (
          <motion.div key="elo" className="flash-stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flash-label">Seu elo atual é</div>
            <img src={getRankEmblemUrl(flash.tier)} alt="" className="rank-emblem" style={{ width: 84, height: 84, margin: "8px 0" }} />
            <div className="flash-value">{flash.eloLabel}</div>
          </motion.div>
        )}

        {stage === 1 && (
          <motion.div key="roles" className="flash-stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flash-label">Suas rotas mais jogadas</div>
            <div className="flash-value" style={{ fontSize: 22 }}>
              {flash.topRoles.length > 0
                ? flash.topRoles.map((r) => ROLE_LABELS[r.role] ?? r.role).join(" · ")
                : "Ainda sem dados suficientes"}
            </div>
          </motion.div>
        )}

        {stage === 2 && (
          <motion.div key="champions" className="flash-stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flash-label">Seus campeões mais jogados</div>
            {flash.topChampions.length > 0 ? (
              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                {flash.topChampions.map((c) => (
                  <div key={c.champion} style={{ textAlign: "center" }}>
                    <img
                      src={getChampionIconUrl(c.champion, ddragonVersion)}
                      alt={c.champion}
                      style={{ width: 64, height: 64, borderRadius: 10, border: "1px solid var(--line)" }}
                    />
                    <div className="text-dim-small" style={{ marginTop: 4 }}>{c.champion}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flash-value" style={{ fontSize: 22 }}>Ainda sem dados suficientes</div>
            )}
          </motion.div>
        )}

        {stage === 3 && (
          <motion.div key="insight" className="flash-stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="flash-label">O que os dados mostram</div>
            <p className="flash-insight">{flash.insight}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary" style={{ marginTop: 28 }} onClick={handleNext}>
        {stage < totalStages - 1 ? "Continuar →" : "Vamos para as próximas perguntas →"}
      </motion.button>
    </div>
  );
}
