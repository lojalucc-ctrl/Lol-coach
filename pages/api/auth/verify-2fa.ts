/**
 * POST /api/auth/verify-2fa
 * Body: { pendingToken: string, code: string }
 *
 * Segunda etapa do login quando o usuário tem 2FA ativo — chamada depois
 * que POST /api/auth/login devolve { needsTwoFactor: true, pendingToken }.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { verifyTwoFactorLogin, ServiceError } from "../../../lib/authService";
import { createSession, setSessionCookie } from "../../../lib/session";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "verify-2fa" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const { pendingToken, code } = req.body ?? {};
  if (!pendingToken || !code) {
    return res.status(400).json({ error: "Informe o código de verificação." });
  }

  try {
    const result = await verifyTwoFactorLogin(pendingToken, code);

    const token = await createSession({
      userId: result.userId,
      email: result.email,
      displayName: result.displayName,
      plan: result.plan,
    });
    setSessionCookie(res, token);

    logSecurityEvent("login_2fa_success", { email: result.email, userId: result.userId, ip, userAgent });
    return res.status(200).json({ email: result.email, displayName: result.displayName, plan: result.plan });
  } catch (err) {
    if (err instanceof ServiceError) {
      logSecurityEvent("login_2fa_failed", { ip, userAgent, reason: err.message });
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/auth/verify-2fa:", err);
    return res.status(500).json({ error: "Erro interno ao verificar o código." });
  }
}
