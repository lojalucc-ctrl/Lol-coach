/**
 * POST /api/security/2fa/disable
 * Body: { password: string }
 *
 * Exige a senha atual — desligar 2FA reduz a segurança da conta, então
 * não pode ser feito só com a sessão (que poderia estar comprometida).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { disableTotp, ServiceError } from "../../../../lib/authService";
import { getSession, readSessionToken } from "../../../../lib/session";
import { verifyCsrf } from "../../../../lib/csrf";
import { getClientIp, getUserAgent } from "../../../../lib/requestInfo";
import { logSecurityEvent } from "../../../../lib/securityLog";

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
    return res.status(400).json({ error: "Informe sua senha atual." });
  }

  try {
    await disableTotp(session.userId, password);
    logSecurityEvent("two_factor_disabled", {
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
    console.error("Erro inesperado em /api/security/2fa/disable:", err);
    return res.status(500).json({ error: "Erro interno." });
  }
}
