/**
 * POST /api/coach/counters
 * Body: { enemyChampion, myRole? }
 *
 * Devolve os campeões que têm matchup FAVORÁVEL contra o campeão
 * inimigo informado — consulta direta em `champion_matchup_notes`
 * (dado real da planilha), SEM IA nenhuma. Usado durante a seleção de
 * campeões, assim que um adversário trava o pick (ver
 * PROJECT_LOG.md, "SUGESTÃO DE COUNTER NA SELEÇÃO").
 *
 * Rate limit bem mais generoso que os endpoints de IA — não tem custo
 * de token nenhum, só leitura de banco.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { checkFixedWindowLimit } from "../../../lib/rateLimiter";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { getChampionReferencesBulk } from "../../../lib/championReferenceRepository";
import type { Role } from "../../../lib/types";

const VALID_ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];
const COUNTERS_PER_DAY = 200; // sem custo de IA, folga grande — protege só contra uso anormal
const WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_COUNTERS_RETORNADOS = 5;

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
    return res.status(401).json({ error: "Faça login para usar a sugestão de counter." });
  }
  if (session.plan !== "paid") {
    return res.status(403).json({ error: "A sugestão de counter é exclusiva do plano pago.", upgradeRequired: true });
  }

  const rl = await checkFixedWindowLimit(`coach-counters:${session.userId}`, COUNTERS_PER_DAY, WINDOW_MS);
  if (!rl.allowed) {
    const horas = Math.ceil(rl.retryAfterSeconds / 3600);
    return res.status(429).json({ error: `Limite diário atingido. Tente de novo em ~${horas}h.` });
  }

  const { enemyChampion, myRole } = req.body ?? {};
  if (typeof enemyChampion !== "string" || !enemyChampion) {
    return res.status(400).json({ error: "enemyChampion é obrigatório." });
  }
  if (myRole !== undefined && !VALID_ROLES.includes(myRole)) {
    return res.status(400).json({ error: "myRole inválido." });
  }

  try {
    const client = getSupabaseAdmin();
    const { data, error } = await client
      .from("champion_matchup_notes")
      .select("campeao, notas")
      .eq("adversario", enemyChampion)
      .eq("resultado", "Favorável");

    if (error) {
      console.error("Erro ao buscar counters:", error.message ?? error);
      return res.status(500).json({ error: "Erro ao buscar counters." });
    }
    if (!data || data.length === 0) {
      return res.status(200).json({ counters: [] });
    }

    // Se a rota foi informada, prioriza counters que costumam ser
    // jogados NAQUELA rota (usa champion_reference.rotas) — evita
    // sugerir um counter que ninguém joga na rota do usuário.
    let candidatos = data;
    if (myRole) {
      const refsMap = await getChampionReferencesBulk(data.map((d) => d.campeao));
      const filtrados = data.filter((d) => refsMap.get(d.campeao)?.rotas?.includes(myRole));
      if (filtrados.length > 0) candidatos = filtrados; // só filtra se sobrar pelo menos 1 — senão mantém a lista cheia
    }

    const counters = candidatos.slice(0, MAX_COUNTERS_RETORNADOS).map((c) => ({ campeao: c.campeao, notas: c.notas }));
    return res.status(200).json({ counters });
  } catch (err) {
    console.error("Erro inesperado em /api/coach/counters:", err);
    return res.status(500).json({ error: "Erro interno." });
  }
}
