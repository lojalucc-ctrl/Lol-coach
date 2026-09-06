import { adjustedTarget, type Benchmark } from "../lib/businessRules";
import { roleLabel } from "../lib/metricMeta";
import { getChampionIconUrl } from "../lib/riotAssets";
import type { NormalizedMatch, Role } from "../lib/types";

interface Props {
  matches: NormalizedMatch[];
  targetBenchmark: Benchmark;
  ddragonVersion: string;
}

function MetricCell({ actual, target, fixed, suffix = "" }: { actual: number; target: number; fixed: number; suffix?: string }) {
  const hit = actual >= target;
  return (
    <span className="cell-metric mono">
      <span className={hit ? "ideal-hit" : "ideal-miss"}>
        {actual.toFixed(fixed)}
        {suffix}
      </span>{" "}
      <span className="text-dim-small">
        / {target.toFixed(fixed)}
        {suffix}
      </span>
    </span>
  );
}

export default function HistoricoPartidas({ matches, targetBenchmark, ddragonVersion }: Props) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Resultado</th>
            <th>Campeão</th>
            <th>Rota</th>
            <th>CS/min</th>
            <th>Visão</th>
            <th>KDA</th>
            <th>Part. abates</th>
          </tr>
        </thead>
        <tbody>
          {matches.map((m) => {
            const role = m.role as Role;
            const csTarget = adjustedTarget(targetBenchmark, role, "csMin");
            const visTarget = adjustedTarget(targetBenchmark, role, "vision");
            const kdaTarget = adjustedTarget(targetBenchmark, role, "kda");
            const kpTarget = adjustedTarget(targetBenchmark, role, "killPart");
            const dateStr = new Date(m.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
            return (
              <tr key={m.matchId}>
                <td>{dateStr}</td>
                <td className={m.win ? "win" : "loss"}>
                  {m.win ? "Vitória" : "Derrota"}
                  {m.earlyDeathSec != null && (
                    <span
                      title={`Você morreu aos ${m.earlyDeathSec}s de jogo — dentro do primeiro minuto.`}
                      style={{ marginLeft: 6, cursor: "help" }}
                    >
                      💀
                    </span>
                  )}
                </td>
                <td>
                  <img
                    src={getChampionIconUrl(m.champion, ddragonVersion)}
                    alt={m.champion}
                    title={m.champion}
                    className="champion-icon"
                    loading="lazy"
                  />
                </td>
                <td>{roleLabel(role)}</td>
                <td><MetricCell actual={m.csMin} target={csTarget} fixed={1} /></td>
                <td><MetricCell actual={m.vision} target={visTarget} fixed={0} /></td>
                <td><MetricCell actual={m.kda} target={kdaTarget} fixed={2} /></td>
                <td><MetricCell actual={m.killPart * 100} target={kpTarget * 100} fixed={0} suffix="%" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
