/**
 * POST /api/coach/ask
 * Body: { tier } — o elo ATUAL do jogador (ex.: "GOLD"), o mesmo valor
 * que o dashboard já mostra na tela, vindo de GET /api/coach/analyze.
 *
 * Gera uma análise de coaching personalizada via IA para a conta ativa do
 * usuário. Ver lib/coachAI.ts para as decisões de segurança do prompt em
 * si; aqui cuidamos do resto: sessão, validação de entrada, limite de uso
 * (custo real de dinheiro por chamada — ver simulação em PROJECT_LOG.md),
 * e histórico.
 *
 * Por que `tier` vem do corpo da requisição em vez de ser buscado de novo
 * na Riot API aqui: o elo atual do jogador não fica salvo em nenhuma
 * tabela (só as partidas individuais ficam, em `partidas`) — só existe
 * "ao vivo" na resposta de /api/coach/analyze, que o dashboard já tem em
 * memória no momento em que o usuário clica pra pedir a análise de IA.
 * Buscar de novo aqui gastaria uma chamada extra à Riot API à toa. O
 * valor é VALIDADO contra a lista fechada de elos existentes
 * (validation.ts::VALID_TIERS) antes de ser usado — não é texto livre.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { checkFixedWindowLimit } from "../../../lib/rateLimiter";
import { getActiveAccount } from "../../../lib/riotAccountRepository";
import { getSavedMatches } from "../../../lib/matchRepository";
import { getEliteBenchmark } from "../../../lib/roleBenchmarkRepository";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { aggregate, buildGaps, getNextBenchmark, mergeRealBenchmark, mostFrequentRole, detectLosingStreak } from "../../../lib/businessRules";
import { tierLabel } from "../../../lib/metricMeta";
import { VALID_TIERS } from "../../../lib/validation";
import { askCoach, AskCoachError, type CoachPromptInput } from "../../../lib/coachAI";

// Limite de uso por plano — controla custo real (cada chamada tem custo
// de tokens de verdade, ver simulação de custos em PROJECT_LOG.md) e
// também evita abuso (alguém clicando o botão em loop).
const ASKS_PER_DAY: Record<"free" | "paid", number> = { free: 3, paid: 15 };
const WINDOW_MS = 24 * 60 * 60 * 1000;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }

  if (!verifyCsrf(req)) {
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Faça login para usar o coach de IA." });
  }

  const plan = session.plan === "paid" ? "paid" : "free";
  const limit = ASKS_PER_DAY[plan];
  const rl = await checkFixedWindowLimit(`coach-ask:${session.userId}`, limit, WINDOW_MS);
  if (!rl.allowed) {
    const horas = Math.ceil(rl.retryAfterSeconds / 3600);
    return res.status(429).json({
      error: `Você já usou suas ${limit} análises de IA de hoje (plano ${plan === "paid" ? "pago" : "free"}). Tente de novo em ~${horas}h.`,
    });
  }

  const { tier: tierRaw } = req.body ?? {};
  const tier = typeof tierRaw === "string" && VALID_TIERS.includes(tierRaw) ? tierRaw : "IRON";

  const account = await getActiveAccount(session.userId);
  if (!account) {
    return res.status(409).json({ error: "Conclua o cadastro (onboarding) antes de usar o coach de IA.", onboardingRequired: true });
  }

  const matches = await getSavedMatches(account.id, 30);
  if (matches.length === 0) {
    return res.status(409).json({ error: "Ainda não temos partidas suas salvas — abra o painel principal primeiro pra analisarmos suas partidas." });
  }

  try {
    const role = mostFrequentRole(matches);
    const agg = aggregate(matches);
    const nextBracketEstimado = getNextBenchmark(tier);
    const eliteBenchmark = await getEliteBenchmark(role, nextBracketEstimado.id);
    const nextBracket = mergeRealBenchmark(nextBracketEstimado, eliteBenchmark);
    const gaps = buildGaps(agg, nextBracket, role);

    const promptInput: CoachPromptInput = {
      role,
      eloAtualLabel: tierLabel(tier),
      eloObjetivoLabel: account.eloObjetivo ? tierLabel(account.eloObjetivo) : nextBracket.label,
      usandoDadosReais: Boolean(nextBracket.isReal),
      gaps,
      agg,
      losingStreak: detectLosingStreak(matches).streak,
    };

    const { analysis, model, inputTokens, outputTokens, custoUsdEstimado } = await askCoach(promptInput);

    const client = getSupabaseAdmin();
    const { error: insertError } = await client.from("coach_sessions").insert({
      usuario_id: session.userId,
      dados_estatisticos_entrada: { role, gaps, agg, usandoDadosReais: promptInput.usandoDadosReais },
      resposta_ia: JSON.stringify(analysis),
      modelo_usado: model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      custo_usd_estimado: custoUsdEstimado,
    });
    if (insertError) {
      console.error("Falha ao gravar coach_sessions (a resposta já foi gerada, só o histórico que não salvou):", insertError.message ?? insertError);
    }

    return res.status(200).json({ analysis, model });
  } catch (err) {
    if (err instanceof AskCoachError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/coach/ask:", err);
    return res.status(500).json({ error: "Erro interno ao gerar a análise." });
  }
}
