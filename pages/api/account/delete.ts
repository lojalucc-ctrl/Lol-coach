/**
 * POST /api/account/delete
 * Body: { password: string }
 *
 * Exclusão de conta self-service (LGPD Art. 18 — direito de eliminação).
 * Exige a senha atual, por ser irreversível. Ver lib/authService.ts::deleteAccount
 * para a explicação do cascade no banco.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { deleteAccount, ServiceError } from "../../../lib/authService";
import { getSession, readSessionToken, clearSessionCookie } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { getClientIp, getUserAgent } from "../../../lib/requestInfo";
import { logSecurityEvent } from "../../../lib/securityLog";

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

  const { password } = req.body ?? {};
  if (!password) {
    return res.status(400).json({ error: "Informe sua senha para confirmar a exclusão." });
  }

  try {
    await deleteAccount(session.userId, password);
    clearSessionCookie(res);
    logSecurityEvent("account_deleted", {
      userId: session.userId,
      email: session.email,
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    if (err instanceof ServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/account/delete:", err);
    return res.status(500).json({ error: "Erro interno ao excluir a conta." });
  }
}
