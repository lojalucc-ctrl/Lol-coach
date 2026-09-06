/**
 * POST /api/auth/login
 * Body: { email: string, password: string }
 *
 * Usa o Supabase Auth de verdade (lib/authService.ts) — ver nota de troca
 * no signup.ts.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { login, ServiceError } from "../../../lib/authService";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "login" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const { email, password } = req.body ?? {};

  try {
    const outcome = await login({ email, password });

    if (outcome.needsTwoFactor) {
      logSecurityEvent("login_2fa_pending", { email, ip, userAgent });
      return res.status(200).json({ needsTwoFactor: true, pendingToken: outcome.pendingToken });
    }

    const result = outcome.result;
    const token = await createSession({
      userId: result.userId,
      email: result.email,
      displayName: result.displayName,
      plan: result.plan,
    });
    setSessionCookie(res, token);

    logSecurityEvent("login_success", { email: result.email, userId: result.userId, ip, userAgent });
    return res.status(200).json({ needsTwoFactor: false, email: result.email, displayName: result.displayName, plan: result.plan });
  } catch (err) {
    if (err instanceof ServiceError) {
      logSecurityEvent(err.status === 429 ? "login_rate_limited" : "login_failed", { email, ip, userAgent, reason: err.message });
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/auth/login:", err);
    return res.status(500).json({ error: "Erro interno ao autenticar." });
  }
}
