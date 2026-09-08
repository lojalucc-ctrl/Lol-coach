/**
 * POST /api/coach/pregame
 * Body: { myChampion, myRole, enemyChampions: string[], enemyLaneOpponent }
 *
 * Análise pré-partida — chamada UMA vez por partida (tela de
 * carregamento), pelo app de desktop. Só plano pago (decisão explícita
 * do usuário — ver PROJECT_LOG.md, "INTELIGÊNCIA DE PARTIDA AO VIVO",
 * pra simulação de custo completa).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { checkFixedWindowLimit } from "../../../lib/rateLimiter";
import { askPregameAnalysis, AskCoachError, type PregamePromptInput } from "../../../lib/coachAI";
import { getChampionReference, getChampionReferencesBulk, getMatchupNote } from "../../../lib/championReferenceRepository";
import { detectCompositionGaps } from "../../../lib/compositionAnalysis";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";
import type { Role } from "../../../lib/types";

const VALID_ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];
const PREGAME_PER_DAY = 10; // ~10 partidas analisadas por dia — ajustável depois com dado real de uso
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
    return res.status(401).json({ error: "Faça login para usar a análise de partida." });
  }
  if (session.plan !== "paid") {
    return res.status(403).json({ error: "A análise de partida ao vivo é exclusiva do plano pago.", upgradeRequired: true });
  }

  const rl = await checkFixedWindowLimit(`coach-pregame:${session.userId}`, PREGAME_PER_DAY, WINDOW_MS);
  if (!rl.allowed) {
    const horas = Math.ceil(rl.retryAfterSeconds / 3600);
    return res.status(429).json({ error: `Limite diário de análises de partida atingido. Tente de novo em ~${horas}h.` });
  }

  const { myChampion, myRole, enemyChampions, enemyLaneOpponent, allyChampions } = req.body ?? {};
  if (typeof myChampion !== "string" || !myChampion) {
    return res.status(400).json({ error: "myChampion é obrigatório." });
  }
  if (!VALID_ROLES.includes(myRole)) {
    return res.status(400).json({ error: "myRole inválido." });
  }
  if (!Array.isArray(enemyChampions) || enemyChampions.length === 0 || !enemyChampions.every((c) => typeof c === "string")) {
    return res.status(400).json({ error: "enemyChampions deve ser uma lista de nomes de campeão." });
  }

  try {
    const [myChampionRef, enemyLaneOpponentRef, enemyRefsMap] = await Promise.all([
      getChampionReference(myChampion),
      typeof enemyLaneOpponent === "string" ? getChampionReference(enemyLaneOpponent) : Promise.resolve(null),
      getChampionReferencesBulk(enemyChampions),
    ]);

    const matchupNote = typeof enemyLaneOpponent === "string" ? await getMatchupNote(myChampion, enemyLaneOpponent, myRole) : null;

    const promptInput: PregamePromptInput = {
      myChampion,
      myRole,
      enemyChampions,
      myChampionRef,
      enemyLaneOpponent: typeof enemyLaneOpponent === "string" ? enemyLaneOpponent : null,
      enemyLaneOpponentRef,
      matchupNote,
    };

    const { analysis, model, inputTokens, outputTokens, custoUsdEstimado } = await askPregameAnalysis(promptInput);

    // Análise de composição — regra simples, SEM IA (pedido do usuário:
    // barato e rápido, já que o dado já existe). Time inteiro = eu +
    // meus 4 aliados (allyChampions, opcional — se o app de desktop não
    // mandar, a análise usa só meu campeão, menos precisa mas não quebra).
    let compositionGaps: ReturnType<typeof detectCompositionGaps> = [];
    if (Array.isArray(allyChampions) && allyChampions.every((c) => typeof c === "string")) {
      const meuTimeCompleto = [myChampion, ...allyChampions];
      const refsMap = await getChampionReferencesBulk(meuTimeCompleto);
      compositionGaps = detectCompositionGaps(meuTimeCompleto.map((c) => refsMap.get(c) ?? null));
    }

    const client = getSupabaseAdmin();
    const { error: insertError } = await client.from("coach_sessions").insert({
      usuario_id: session.userId,
      dados_estatisticos_entrada: { tipo: "pregame", myChampion, myRole, enemyChampions, enemyLaneOpponent },
      resposta_ia: JSON.stringify(analysis),
      modelo_usado: model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      custo_usd_estimado: custoUsdEstimado,
    });
    if (insertError) {
      console.error("Falha ao gravar coach_sessions (pré-jogo):", insertError.message ?? insertError);
    }

    return res.status(200).json({ analysis, compositionGaps });
  } catch (err) {
    if (err instanceof AskCoachError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/coach/pregame:", err);
    return res.status(500).json({ error: "Erro interno ao gerar a análise." });
  }
}
