import { useState, type ChangeEvent } from "react";
import { weeksToCloseGap } from "../lib/businessRules";
import { METRIC_META } from "../lib/metricMeta";
import type { TrainingPlanItem } from "../lib/types";

interface Props {
  topGap: TrainingPlanItem | null;
}

/**
 * Único componente com estado próprio (o slider de frequência de treino).
 * Recalcula na hora, sem precisar refazer a chamada à API — os dados já
 * vieram todos em /api/coach/analyze; isso aqui é só matemática em cima deles.
 */
export default function SimulacaoSonho({ topGap }: Props) {
  const [freq, setFreq] = useState(3);

  if (!topGap) {
    return (
      <div className="dream-result">
        Suas métricas já batem a meta do próximo elo — a subida agora depende principalmente de
        volume de partidas e consistência.
      </div>
    );
  }

  const weeks = weeksToCloseGap(topGap.gapPct, freq);
  const label = METRIC_META[topGap.metric].label.toLowerCase();

  return (
    <div>
      <div className="slider-row">
        <input
          type="range"
          min={1}
          max={15}
          value={freq}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setFreq(Number(e.target.value))}
        />
        <div className="slider-val">{freq}x/sem</div>
      </div>
      <div className="dream-result">
        Jogando <b>{freq}x por semana</b> com foco deliberado em <b>{label}</b>, a estimativa é
        fechar essa lacuna em aproximadamente <b>{weeks} semana{weeks !== 1 ? "s" : ""}</b>.{" "}
        <span className="text-dim-small">(estimativa ilustrativa, não uma garantia)</span>
      </div>
    </div>
  );
}
