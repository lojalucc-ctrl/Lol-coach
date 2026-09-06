import { METRIC_META } from "../lib/metricMeta";
import type { DiagnosticChip } from "../lib/businessRules";

interface Props {
  chips: DiagnosticChip[];
}

export default function DiagnosticoChips({ chips }: Props) {
  return (
    <div className="chip-row">
      {chips.map((c) => (
        <span className={`chip ${c.kind === "gap" ? "gap" : "ok"}`} key={c.metric}>
          {c.kind === "gap" ? "⚠ " : "✓ "}
          {METRIC_META[c.metric].label}
          {c.kind === "gap" ? " abaixo do esperado" : " dentro do padrão"}
        </span>
      ))}
    </div>
  );
}
