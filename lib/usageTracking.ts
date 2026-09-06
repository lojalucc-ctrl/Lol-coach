/**
 * Painel de "uso e custos" — mostrado só pro admin (pages/admin/index.tsx).
 *
 * DECISÃO IMPORTANTE, documentada: pesquisei e NENHUMA das três ferramentas
 * (Supabase, Upstash, Vercel) tem uma API pública/estável que devolva "%
 * do plano grátis usado" — cada uma só mostra isso no próprio painel
 * visual. Em vez de arriscar um endpoint adivinhado (que poderia
 * simplesmente não existir ou mudar sem aviso), este módulo:
 *   1. Sempre devolve um link direto pra página de uso real de cada
 *      ferramenta — sempre correto, é a fonte oficial.
 *   2. Complementa com métricas que NÓS calculamos com certeza (contagem
 *      de linhas nas nossas próprias tabelas do Supabase) — não é "% de
 *      armazenamento usado", mas dá uma noção de crescimento sem depender
 *      de adivinhar uma API de terceiro.
 *
 * Se um dia o Supabase/Upstash/Vercel publicarem uma API de uso oficial e
 * estável, é aqui que ela entraria — a estrutura já está pronta para isso
 * (ver `automated: false` em cada provedor).
 */
import { getSupabaseAdmin } from "./supabaseAdmin";

export interface ProviderUsage {
  provider: "supabase" | "upstash" | "vercel" | "anthropic";
  label: string;
  automated: boolean; // false = não temos como calcular isso automaticamente ainda
  manageUrl: string; // link direto pro painel oficial daquele provedor
  computedMetrics?: { label: string; value: number | string }[]; // números que calculamos nós mesmos
  note: string;
}

function startOfTodayIso(now: Date = new Date()): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function formatUsd(value: number): string {
  return `US$ ${value.toFixed(2)}`;
}

/**
 * Diferente de Supabase/Upstash/Vercel (que não têm API pública de uso),
 * o gasto de IA a gente CALCULA com precisão total — cada chamada em
 * lib/coachAI.ts já grava os tokens exatos e o custo estimado na hora
 * (ver sql/009_coach_sessions_cost_tracking_schema.sql). Por isso este é
 * o único provedor com `automated: true`.
 */
async function getAnthropicUsage(client: any, now: Date): Promise<ProviderUsage> {
  const todayIso = startOfTodayIso(now);

  const [totalResult, todayResult] = await Promise.all([
    client.from("coach_sessions").select("input_tokens, output_tokens, custo_usd_estimado"),
    client.from("coach_sessions").select("custo_usd_estimado").gte("criado_em", todayIso),
  ]);

  const totalRows = totalResult.data ?? [];
  const todayRows = todayResult.data ?? [];

  if (totalResult.error) {
    console.error("[usageTracking] Erro ao consultar coach_sessions:", totalResult.error);
  }

  const totalCalls = totalRows.length;
  const totalTokens = totalRows.reduce((sum: number, r: any) => sum + (r.input_tokens ?? 0) + (r.output_tokens ?? 0), 0);
  const totalCostUsd = totalRows.reduce((sum: number, r: any) => sum + (Number(r.custo_usd_estimado) || 0), 0);
  const todayCostUsd = todayRows.reduce((sum: number, r: any) => sum + (Number(r.custo_usd_estimado) || 0), 0);

  return {
    provider: "anthropic",
    label: "Anthropic (coach de IA)",
    automated: true,
    manageUrl: "https://console.anthropic.com/settings/billing",
    computedMetrics: [
      { label: "Análises geradas (total)", value: totalCalls },
      { label: "Tokens consumidos (total)", value: totalTokens },
      { label: "Gasto estimado hoje", value: formatUsd(todayCostUsd) },
      { label: "Gasto estimado (total)", value: formatUsd(totalCostUsd) },
    ],
    note:
      "Calculado por nós a partir dos tokens reais de cada chamada (ver lib/coachAI.ts) — diferente dos " +
      "outros três provedores, este número É exato para o que passou por aqui. Ainda assim, o extrato oficial " +
      "de cobrança fica no link (pode incluir outros usos da mesma chave, se houver).",
  };
}

export async function getUsageOverview(client = getSupabaseAdmin(), now: Date = new Date()): Promise<ProviderUsage[]> {
  const [profilesCount, partidasCount, eventsCount, anthropicUsage] = await Promise.all([
    countRows(client, "profiles"),
    countRows(client, "partidas"),
    countRows(client, "security_events"),
    getAnthropicUsage(client, now),
  ]);

  return [
    {
      provider: "supabase",
      label: "Supabase (banco de dados)",
      automated: false,
      manageUrl: "https://supabase.com/dashboard/project/_/settings/billing/usage",
      computedMetrics: [
        { label: "Usuários cadastrados", value: profilesCount },
        { label: "Partidas salvas", value: partidasCount },
        { label: "Eventos de segurança registrados", value: eventsCount },
      ],
      note:
        "Não existe API pública estável para saber a % exata de armazenamento/banda usada — " +
        "os números acima são contagens que calculamos nós mesmos (uma noção de crescimento, " +
        "não o real uso de MB/GB). Para o número oficial, veja o link do painel.",
    },
    {
      provider: "upstash",
      label: "Upstash (Redis — sessão e rate limiting)",
      automated: false,
      manageUrl: "https://console.upstash.com/redis",
      note:
        "O Upstash não expõe uma API pública estável de uso/faturamento. O plano gratuito " +
        "(500 mil comandos/mês, 256MB) costuma ser bem folgado para sessão + rate limiting de " +
        "um produto nesta fase — mas confira o número oficial no link.",
    },
    {
      provider: "vercel",
      label: "Vercel (hospedagem)",
      automated: false,
      manageUrl: "https://vercel.com/dashboard/usage",
      note:
        "Mesma situação: a Vercel não publica uma API estável de % de uso do plano gratuito. " +
        "O painel de uso deles é a fonte confiável.",
    },
    anthropicUsage,
  ];
}

async function countRows(client: any, table: string): Promise<number> {
  const { count, error } = await client.from(table).select("id", { count: "exact", head: true });
  if (error) {
    console.error(`[usageTracking] Erro ao contar linhas de "${table}":`, error);
    return 0;
  }
  return count ?? 0;
}
