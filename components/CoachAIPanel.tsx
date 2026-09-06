import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { apiPost } from "../lib/apiClient";

interface CoachAnalysis {
  diagnostico: string;
  causa: string;
  acoes: string[];
}

interface Props {
  tier: string;
}

/**
 * Painel do coach de IA. A resposta vem estruturada (diagnóstico/causa/
 * ações, ver lib/coachAI.ts) e é revelada em etapas — cada parte vira um
 * bloco visual próprio, em vez de um parágrafo cru jogado na tela.
 *
 * Nota: a versão anterior desta tela lia a análise em voz alta via Web
 * Speech API (nativa do navegador). Removido a pedido do usuário — o
 * resultado não ficou bom na prática (vozes robóticas do navegador,
 * inconsistentes entre sistemas). Mantida a revelação em etapas sozinha,
 * que já dá uma sensação melhor que jogar tudo de uma vez.
 */
export default function CoachAIPanel({ tier }: Props) {
  const [status, setStatus] = useState<"idle" | "loading" | "revealing" | "error">("idle");
  const [analysis, setAnalysis] = useState<CoachAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState(0); // 0=diagnóstico, 1=causa, 2=ações
  const [checked, setChecked] = useState<Set<number>>(new Set());

  async function handleAsk() {
    setStatus("loading");
    setError(null);
    setChecked(new Set());
    const res = await apiPost("/api/coach/ask", { tier });
    if (!res.ok) {
      setError(res.data?.error ?? "Não foi possível gerar a análise agora.");
      setStatus("error");
      return;
    }
    setAnalysis(res.data.analysis);
    setStage(0);
    setStatus("revealing");
  }

  function toggleChecked(i: number) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function reset() {
    setStatus("idle");
    setAnalysis(null);
  }

  return (
    <div>
      {status === "idle" && (
        <>
          <p className="text-sm text-text-dim mb-3">
            Peça uma análise personalizada — a IA olha seus maiores gargalos e sugere o que treinar essa semana.
          </p>
          <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary" onClick={handleAsk}>
            Pedir análise ao coach de IA →
          </motion.button>
        </>
      )}

      {status === "loading" && (
        <div style={{ textAlign: "center", padding: "20px 0" }}>
          <div className="spinner" />
          <p className="text-dim-small">Seu coach está analisando suas partidas…</p>
        </div>
      )}

      {status === "revealing" && analysis && (
        <div>
          <div className="onboarding-progress" style={{ marginBottom: 20 }}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`onboarding-progress-dot ${i < stage ? "done" : i === stage ? "active" : ""}`} />
            ))}
          </div>

          <AnimatePresence mode="wait">
            {stage === 0 && (
              <motion.div key="diagnostico" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="coach-block coach-block-diagnostico">
                <div className="coach-block-label">🔍 Diagnóstico</div>
                <p className="coach-block-text">{analysis.diagnostico}</p>
              </motion.div>
            )}
            {stage === 1 && (
              <motion.div key="causa" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="coach-block coach-block-causa">
                <div className="coach-block-label">💡 Por que isso acontece</div>
                <p className="coach-block-text">{analysis.causa}</p>
              </motion.div>
            )}
            {stage === 2 && (
              <motion.div key="acoes" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="coach-block coach-block-acoes">
                <div className="coach-block-label">✅ Seu plano pra essa semana</div>
                <ul className="coach-checklist">
                  {analysis.acoes.map((acao, i) => (
                    <li key={i} onClick={() => toggleChecked(i)} className={checked.has(i) ? "checked" : ""}>
                      <span className="coach-checkbox">{checked.has(i) ? "✓" : ""}</span>
                      {acao}
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>

          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            {stage < 2 ? (
              <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary" onClick={() => setStage(stage + 1)}>
                Continuar →
              </motion.button>
            ) : (
              <button className="reset-link" onClick={reset}>
                Pedir outra análise
              </button>
            )}
          </div>
        </div>
      )}

      {status === "error" && (
        <motion.div className="status-box error" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {error}
        </motion.div>
      )}
    </div>
  );
}
