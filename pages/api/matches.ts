/**
 * GET /api/matches?limit=50
 *
 * Devolve as partidas já salvas da CONTA DE LOL ATIVA do usuário logado,
 * direto do Supabase — sem gastar chamada nenhuma na Riot API. Existe
 * para dar suporte a uma futura tela de "meu progresso" que não precise
 * reanalisar toda vez.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../lib/session";
import { getActiveAccount } from "../../lib/riotAccountRepository";
import { getSavedMatches } from "../../lib/matchRepository";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Faça login para ver seu histórico." });
  }

  const account = await getActiveAccount(session.userId);
  if (!account) {
    return res.status(409).json({ error: "Conclua o cadastro (onboarding) antes de acessar seu histórico.", onboardingRequired: true });
  }

  const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
  const limit = Math.min(200, Math.max(1, Number(limitParam) || 50));

  const matches = await getSavedMatches(account.id, limit);
  return res.status(200).json({ matches });
}
