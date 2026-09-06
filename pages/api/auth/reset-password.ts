/**
 * POST /api/auth/reset-password
 * Body: { accessToken: string, newPassword: string }
 *
 * Chamada pela página pages/auth/reset-password.tsx depois que o usuário
 * escolhe a senha nova. Não cria sessão — depois de trocar a senha, o
 * usuário é levado para /login e entra normalmente com a senha nova (mais
 * simples e mais seguro do que logar automaticamente aqui).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { resetPassword, ServiceError } from "../../../lib/authService";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "reset-password" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const { accessToken, newPassword } = req.body ?? {};
  if (!accessToken) {
    return res.status(400).json({ error: "Token de recuperação ausente." });
  }

  try {
    await resetPassword(accessToken, newPassword ?? "");
    logSecurityEvent("password_reset_completed", { ip, userAgent });
    return res.status(200).json({ ok: true });
  } catch (err) {
    if (err instanceof ServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/auth/reset-password:", err);
    return res.status(500).json({ error: "Erro interno ao trocar a senha." });
  }
}
