/**
 * POST /api/auth/confirm-callback
 * Body: { accessToken: string }
 *
 * Chamada pela página pages/auth/callback.tsx, logo depois que o usuário
 * clica no link de confirmação do e-mail. O Supabase já validou o token
 * de confirmação nesse momento (isso acontece no servidor do Supabase, ao
 * abrir o link) e devolveu um access_token válido na URL de retorno —
 * aqui a gente só confirma que esse token é genuíno e cria a NOSSA sessão
 * (cookie, lib/session.ts), do mesmo jeito que login/signup fariam.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { confirmEmailCallback, ServiceError } from "../../../lib/authService";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "confirm-callback" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const { accessToken } = req.body ?? {};
  if (!accessToken) {
    return res.status(400).json({ error: "Token de confirmação ausente." });
  }

  try {
    const result = await confirmEmailCallback(accessToken);

    const token = await createSession({
      userId: result.userId,
      email: result.email,
      displayName: result.displayName,
      plan: result.plan,
    });
    setSessionCookie(res, token);

    logSecurityEvent("email_confirmed", { userId: result.userId, email: result.email, ip, userAgent });
    return res.status(200).json({ email: result.email, displayName: result.displayName, plan: result.plan });
  } catch (err) {
    if (err instanceof ServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/auth/confirm-callback:", err);
    return res.status(500).json({ error: "Erro interno ao confirmar o e-mail." });
  }
}
