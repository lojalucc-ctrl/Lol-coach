/**
 * POST /api/auth/forgot-password
 * Body: { email: string, captchaToken?: string }
 *
 * Sempre responde com sucesso, independente de o e-mail existir ou não —
 * ver comentário em lib/authService.ts::requestPasswordReset sobre por
 * que isso é proposital (não vazar quais e-mails têm conta).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { requestPasswordReset } from "../../../lib/authService";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "forgot-password" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const { email, captchaToken } = req.body ?? {};

  try {
    await requestPasswordReset(email ?? "", { ip, captchaToken });
    logSecurityEvent("password_reset_requested", { email, ip, userAgent });
  } catch (err) {
    // Mesmo em erro interno, não expomos detalhes — só logamos.
    console.error("Erro inesperado em /api/auth/forgot-password:", err);
  }

  // Sempre 200, sempre a mesma mensagem.
  return res.status(200).json({ message: "Se esse e-mail estiver cadastrado, você vai receber um link de recuperação." });
}
