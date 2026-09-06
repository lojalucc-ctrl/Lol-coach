/**
 * GET /api/accounts/list
 *
 * Lista todas as contas de LoL vinculadas ao usuário logado, e qual delas
 * está ativa — usado pelo seletor de contas no topo do dashboard (ver
 * PROJECT_LOG.md, "MULTIPLAS CONTAS DE LOL POR USUARIO").
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { listAccounts, getUserProfile } from "../../../lib/riotAccountRepository";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Não autenticado." });
  }

  const [accounts, profile] = await Promise.all([listAccounts(session.userId), getUserProfile(session.userId)]);

  return res.status(200).json({ accounts, activeAccountId: profile?.activeRiotAccountId ?? null });
}
