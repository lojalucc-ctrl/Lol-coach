import { useEffect, useState } from "react";
import { useRouter } from "next/router";

interface Stats {
  totalUsers: number;
  paidUsers: number;
  freeUsers: number;
  signupsToday: number;
  loginFailuresToday: number;
  rateLimitHitsToday: number;
  csrfRejectionsToday: number;
}

interface SecurityEvent {
  id: string;
  event_type: string;
  user_id: string | null;
  email: string | null;
  ip: string | null;
  user_agent: string | null;
  metadata: any;
  created_at: string;
}

interface ProviderUsage {
  provider: string;
  label: string;
  automated: boolean;
  manageUrl: string;
  computedMetrics?: { label: string; value: number | string }[];
  note: string;
}

const EVENT_LABELS: Record<string, string> = {
  login_success: "Login OK",
  login_failed: "Login falhou",
  login_rate_limited: "Login bloqueado (rate limit)",
  login_2fa_pending: "Login aguardando código 2FA",
  login_2fa_success: "Código 2FA confirmado",
  login_2fa_failed: "Código 2FA errado",
  logout: "Saiu da conta",
  signup_success: "Cadastro OK",
  signup_failed: "Cadastro falhou",
  signup_rate_limited: "Cadastro bloqueado (rate limit)",
  email_confirmed: "E-mail confirmado",
  password_reset_requested: "Pediu recuperação de senha",
  password_reset_completed: "Trocou a senha",
  plan_upgraded: "Upgrade de plano (mock)",
  csrf_rejected: "CSRF rejeitado",
  captcha_failed: "CAPTCHA falhou",
  two_factor_enabled: "2FA ativado",
  two_factor_disabled: "2FA desativado",
  account_deleted: "Conta excluída",
};

/**
 * Painel só para o dono do produto — protegido por profiles.is_admin
 * (ver lib/adminAuth.ts). Não aparece em nenhum menu do painel comum; o
 * acesso é só pela URL direta /admin.
 */
export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [usage, setUsage] = useState<ProviderUsage[]>([]);

  useEffect(() => {
    async function load() {
      const [statsRes, logsRes, usageRes] = await Promise.all([
        fetch("/api/admin/stats"),
        fetch("/api/admin/logs?limit=100"),
        fetch("/api/admin/usage"),
      ]);
      if (statsRes.status === 403 || logsRes.status === 403) {
        setDenied(true);
        setLoading(false);
        return;
      }
      setStats(await statsRes.json());
      const logsBody = await logsRes.json();
      setEvents(logsBody.events ?? []);
      if (usageRes.ok) {
        const usageBody = await usageRes.json();
        setUsage(usageBody.usage ?? []);
      }
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="container-app flex items-center justify-center min-h-screen">
        <div className="spinner" />
      </div>
    );
  }

  if (denied) {
    return (
      <div className="container-app flex items-center justify-center min-h-screen !pt-0">
        <div className="card text-center max-w-md">
          <h2 className="mb-2">Acesso restrito</h2>
          <p className="text-dim-small mb-4">Esta área é só para o administrador do produto.</p>
          <button className="btn btn-primary" onClick={() => router.push("/")}>Voltar ao painel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="container-app">
      <div className="topbar">
        <div className="logo-hex">LC</div>
        <div>
          <h1>Painel do Dono</h1>
          <div className="sub">Estatísticas e logs de segurança — visível só para admin</div>
        </div>
        <button className="reset-link" style={{ marginLeft: "auto" }} onClick={() => router.push("/")}>
          Voltar ao painel
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
        <StatCard label="Usuários totais" value={stats!.totalUsers} />
        <StatCard label="Pagos" value={stats!.paidUsers} accent="teal" />
        <StatCard label="Free" value={stats!.freeUsers} />
        <StatCard label="Cadastros hoje" value={stats!.signupsToday} />
        <StatCard label="Logins falhos (hoje)" value={stats!.loginFailuresToday} accent="warn" />
        <StatCard label="Rate limit (hoje)" value={stats!.rateLimitHitsToday} accent="warn" />
        <StatCard label="CSRF rejeitados (hoje)" value={stats!.csrfRejectionsToday} accent="bad" />
      </div>

      <div className="card">
        <h2>Uso e custos das ferramentas</h2>
        <div className="desc">
          Nenhuma das três tem uma API pública estável pra "% do plano usado" — por isso, link
          direto pro painel real de cada uma, mais o que conseguimos calcular por conta própria.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {usage.map((u) => (
            <div key={u.provider} className="usage-card" style={u.automated ? { borderColor: "var(--teal)" } : undefined}>
              <div className="usage-card-title">
                {u.label}
                {u.automated && (
                  <span style={{ marginLeft: 8, fontSize: 10, color: "var(--teal)", textTransform: "uppercase", letterSpacing: 0.5 }}>
                    ● exato
                  </span>
                )}
              </div>
              {u.computedMetrics && (
                <div className="usage-metrics">
                  {u.computedMetrics.map((m) => (
                    <div key={m.label} className="usage-metric-row">
                      <span className="text-dim-small">{m.label}</span>
                      <span className="mono">{m.value}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-dim-small usage-note">{u.note}</p>
              <a href={u.manageUrl} target="_blank" rel="noopener" className="btn-small usage-link">
                Ver uso real →
              </a>
            </div>
          ))}
          {usage.length === 0 && <p className="text-dim-small">Carregando…</p>}
        </div>
      </div>

      <div className="card">
        <h2>Log de eventos de segurança</h2>
        <div className="desc">Últimos {events.length} eventos, mais recente primeiro.</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Quando</th>
                <th>Evento</th>
                <th>E-mail</th>
                <th>IP</th>
                <th>Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>{new Date(e.created_at).toLocaleString("pt-BR")}</td>
                  <td>{EVENT_LABELS[e.event_type] ?? e.event_type}</td>
                  <td>{e.email ?? "—"}</td>
                  <td className="mono">{e.ip ?? "—"}</td>
                  <td className="text-dim-small">{e.metadata ? JSON.stringify(e.metadata) : "—"}</td>
                </tr>
              ))}
              {events.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-dim-small text-center">Nenhum evento registrado ainda.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent?: "teal" | "warn" | "bad" }) {
  const color =
    accent === "teal" ? "var(--teal)" : accent === "warn" ? "var(--yellow)" : accent === "bad" ? "var(--red)" : "var(--gold-bright)";
  return (
    <div className="card" style={{ marginBottom: 0 }}>
      <div className="text-dim-small mb-1">{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "'Rajdhani', sans-serif", color }}>{value}</div>
    </div>
  );
}
