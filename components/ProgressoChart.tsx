import type { NormalizedMatch } from "../lib/types";

interface Props {
  matches: NormalizedMatch[];
  csTarget: number;
}

/**
 * SVG desenhado à mão (sem recharts/chart.js) — o volume de dados aqui é
 * pequeno (poucas partidas por vez) e um SVG simples evita puxar uma
 * biblioteca inteira de gráficos só para uma linha com bolinhas.
 */
export default function ProgressoChart({ matches, csTarget }: Props) {
  const w = 800;
  const h = 180;
  const pad = 30;
  const values = matches.map((m) => m.csMin);
  const maxV = Math.max(...values, 1) * 1.15;
  const stepX = (w - pad * 2) / Math.max(1, values.length - 1);

  const points = values.map((v, i) => {
    const x = pad + i * stepX;
    const y = h - pad - (v / maxV) * (h - pad * 2);
    return [x, y] as const;
  });
  const path = points.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const targetY = h - pad - (csTarget / maxV) * (h - pad * 2);

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} xmlns="http://www.w3.org/2000/svg">
        <line x1={pad} y1={targetY} x2={w - pad} y2={targetY} stroke="var(--teal)" strokeDasharray="4 4" strokeWidth={1.4} />
        <text x={w - pad} y={targetY - 6} fill="var(--teal)" fontSize={10} textAnchor="end">
          meta CS/min
        </text>
        <path d={path} fill="none" stroke="var(--gold)" strokeWidth={2} />
        {points.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill="var(--gold)" />
        ))}
      </svg>
    </div>
  );
}
