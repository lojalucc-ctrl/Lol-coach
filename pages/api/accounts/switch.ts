/**
 * POST /api/accounts/switch
 * Body: { accountId }
 *
 * Troca qual conta de LoL está ativa no seletor do dashboard. Depois de
 * chamar este endpoint, GET /api/coach/analyze e GET /api/matches passam
 * a responder com dados da conta recém-selecionada.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { setActiveAccount } from "../../../lib/riotAccountRepository";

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
    return res.status(401).json({ error: "Não autenticado." });
  }

  const { accountId } = req.body ?? {};
  if (!accountId || typeof accountId !== "string") {
    return res.status(400).json({ error: "accountId é obrigatório." });
  }

  const result = await setActiveAccount(session.userId, accountId);
  if (!result.ok) {
    return res.status(404).json({ error: result.error });
  }

  return res.status(200).json({ ok: true });
}
