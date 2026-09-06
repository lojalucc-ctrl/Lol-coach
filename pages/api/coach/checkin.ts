/**
 * POST /api/coach/checkin
 * Body: { myChampion, myRole, enemyChampions, enemyLaneOpponent, gatilho,
 *         gameTimeMinutes, meuCs, csAdversario, minhasKills, minhasMortes, minhasAssistencias }
 *
 * Check-in de partida — chamado nos 3 gatilhos (primeira torre, segundo
 * dragão, arauto). Reaproveita o MESMO contexto do pré-jogo (repetido no
 * corpo da requisição pelo app de desktop) — isso ativa o cache de
 * prompt da Anthropic automaticamente, sem precisarmos gerenciar sessão
 * nenhuma no servidor entre chamadas.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { checkFixedWindowLimit } from "../../../lib/rateLimiter";
import { askCheckinAnalysis, AskCoachError, type PregamePromptInput, type CheckinPromptInput } from "../../../lib/coachAI";
import { getChampionReference } from "../../../lib/championReferenceRepository";
import { getEliteBenchmark } from "../../../lib/roleBenchmarkRepository";
import { TOP_BRACKET_ID } from "../../../lib/businessRules";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";
import type { Role } from "../../../lib/types";

const VALID_ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];
const VALID_GATILHOS = ["primeira-torre", "segundo-dragao", "arauto"];
const CHECKIN_PER_DAY = 40; // ~3 por partida x ~13 partidas — folga em cima do esperado
const WINDOW_MS = 24 * 60 * 60 * 1000;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }
  if (!verifyCsrf(req)) {
    return res.status(403).json({ error: "Token CSRF inválido ou ausente." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Faça login para usar o check-in de partida." });
  }
  if (session.plan !== "paid") {
    return res.status(403).json({ error: "O check-in de partida ao vivo é exclusivo do plano pago.", upgradeRequired: true });
  }

  const rl = await checkFixedWindowLimit(`coach-checkin:${session.userId}`, CHECKIN_PER_DAY, WINDOW_MS);
  if (!rl.allowed) {
    const horas = Math.ceil(rl.retryAfterSeconds / 3600);
    return res.status(429).json({ error: `Limite diário de check-ins atingido. Tente de novo em ~${horas}h.` });
  }

  const { myChampion, myRole, enemyChampions, enemyLaneOpponent, gatilho, gameTimeMinutes, meuCs, csAdversario, minhasKills, minhasMortes, minhasAssistencias } = req.body ?? {};

  if (typeof myChampion !== "string" || !myChampion) return res.status(400).json({ error: "myChampion é obrigatório." });
  if (!VALID_ROLES.includes(myRole)) return res.status(400).json({ error: "myRole inválido." });
  if (!VALID_GATILHOS.includes(gatilho)) return res.status(400).json({ error: "gatilho inválido." });
  if ([gameTimeMinutes, meuCs, csAdversario, minhasKills, minhasMortes, minhasAssistencias].some((v) => typeof v !== "number")) {
    return res.status(400).json({ error: "Campos numéricos ausentes ou inválidos." });
  }

  try {
    const [myChampionRef, enemyLaneOpponentRef, eliteBenchmark] = await Promise.all([
      getChampionReference(myChampion),
      typeof enemyLaneOpponent === "string" ? getChampionReference(enemyLaneOpponent) : Promise.resolve(null),
      getEliteBenchmark(myRole, TOP_BRACKET_ID),
    ]);

    // CS ideal = taxa real de jogadores de elite (role_benchmarks, dado
    // medido de verdade, ver PROJECT_LOG.md) × minutos de jogo até agora.
    // Sem dado real disponível ainda pra essa rota, cai numa estimativa
    // conservadora (7 CS/min, "média" genérica) — nunca quebra a análise.
    const csPorMinutoIdeal = eliteBenchmark?.csMin ?? 7;
    const csIdealElite = csPorMinutoIdeal * (typeof gameTimeMinutes === "number" ? gameTimeMinutes : 0);

    const pregameContext: PregamePromptInput = {
      myChampion,
      myRole,
      enemyChampions: Array.isArray(enemyChampions) ? enemyChampions : [],
      myChampionRef,
      enemyLaneOpponent: typeof enemyLaneOpponent === "string" ? enemyLaneOpponent : null,
      enemyLaneOpponentRef,
      matchupNote: null,
    };

    const checkinInput: CheckinPromptInput = {
      myChampion,
      myRole,
      gatilho,
      meuCs,
      csAdversario,
      csIdealElite,
      minhasKills,
      minhasMortes,
      minhasAssistencias,
    };

    const { analysis, model, inputTokens, outputTokens, custoUsdEstimado } = await askCheckinAnalysis(pregameContext, checkinInput);

    const client = getSupabaseAdmin();
    const { error: insertError } = await client.from("coach_sessions").insert({
      usuario_id: session.userId,
      dados_estatisticos_entrada: { tipo: "checkin", gatilho, myChampion, myRole, meuCs, csAdversario, csIdealElite, minhasKills, minhasMortes, minhasAssistencias },
      resposta_ia: JSON.stringify(analysis),
      modelo_usado: model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      custo_usd_estimado: custoUsdEstimado,
    });
    if (insertError) {
      console.error("Falha ao gravar coach_sessions (check-in):", insertError.message ?? insertError);
    }

    return res.status(200).json({ analysis, csIdealElite });
  } catch (err) {
    if (err instanceof AskCoachError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/coach/checkin:", err);
    return res.status(500).json({ error: "Erro interno ao gerar o check-in." });
  }
}
