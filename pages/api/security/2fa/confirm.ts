/**
 * POST /api/security/2fa/confirm
 * Body: { code: string }
 *
 * Confirma o primeiro código digitado depois de escanear/digitar o
 * segredo no app autenticador — só a partir daqui o 2FA fica realmente
 * ativo. Devolve os códigos de recuperação em texto puro UMA ÚNICA VEZ
 * (depois disso só existem como hash no banco).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { confirmTotp, ServiceError } from "../../../../lib/authService";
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

  const { code } = req.body ?? {};
  if (!code) {
    return res.status(400).json({ error: "Informe o código do app autenticador." });
  }

  try {
    const result = await confirmTotp(session.userId, code);
    logSecurityEvent("two_factor_enabled", {
      userId: session.userId,
      email: session.email,
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
    });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/security/2fa/confirm:", err);
    return res.status(500).json({ error: "Erro interno." });
  }
}
