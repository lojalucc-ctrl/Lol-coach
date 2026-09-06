/**
 * POST /api/auth/logout — encerra a sessão atual (limpa o cookie e o
 * registro em memória).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { destroySession, clearSessionCookie, readSessionToken, getSession } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { getClientIp, getUserAgent } from "../../../lib/requestInfo";
import { logSecurityEvent } from "../../../lib/securityLog";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const ip = getClientIp(req);
  const userAgent = getUserAgent(req);

  if (!verifyCsrf(req)) {
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "logout" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  await destroySession(token);
  clearSessionCookie(res);
  if (session) logSecurityEvent("logout", { userId: session.userId, email: session.email, ip, userAgent });
  return res.status(200).json({ ok: true });
}
