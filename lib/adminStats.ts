/**
 * Estatísticas agregadas para o painel de administração
 * (pages/admin/index.tsx). Cada número vem de uma contagem simples —
 * evita depender de funções SQL customizadas (RPC) para manter a
 * infraestrutura enxuta nesta fase do MVP.
 */
import { getSupabaseAdmin } from "./supabaseAdmin";

export interface AdminStats {
  totalUsers: number;
  paidUsers: number;
  freeUsers: number;
  signupsToday: number;
  loginFailuresToday: number;
  rateLimitHitsToday: number;
  csrfRejectionsToday: number;
}

function startOfTodayIso(now: Date = new Date()): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

async function countRows(client: any, table: string, applyFilters: (q: any) => any): Promise<number> {
  const base = client.from(table).select("id", { count: "exact", head: true });
  const query = applyFilters(base) ?? base;
  const { count, error } = await query;
  if (error) {
    console.error(`[adminStats] Erro ao contar linhas de "${table}":`, error);
    return 0;
  }
  return count ?? 0;
}

export async function getAdminStats(client = getSupabaseAdmin(), now: Date = new Date()): Promise<AdminStats> {
  const todayIso = startOfTodayIso(now);

  const [totalUsers, paidUsers, signupsToday, loginFailuresToday, rateLimitHitsToday, csrfRejectionsToday] = await Promise.all([
    countRows(client, "profiles", (q) => q),
    countRows(client, "profiles", (q) => q.eq("plan", "paid")),
    countRows(client, "profiles", (q) => q.gte("created_at", todayIso)),
    countRows(client, "security_events", (q) => q.eq("event_type", "login_failed").gte("created_at", todayIso)),
    countRows(client, "security_events", (q) => q.eq("event_type", "login_rate_limited").gte("created_at", todayIso)),
    countRows(client, "security_events", (q) => q.eq("event_type", "csrf_rejected").gte("created_at", todayIso)),
  ]);

  return {
    totalUsers,
    paidUsers,
    freeUsers: totalUsers - paidUsers,
    signupsToday,
    loginFailuresToday,
    rateLimitHitsToday,
    csrfRejectionsToday,
  };
}
