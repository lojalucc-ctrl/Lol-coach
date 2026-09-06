/**
 * POST /api/security/2fa/enroll — exige sessão. Gera um segredo TOTP novo
 * (pendente até confirmar) e devolve para o cliente montar a tela de
 * configuração.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { enrollTotp, ServiceError } from "../../../../lib/authService";
import { getSession, readSessionToken } from "../../../../lib/session";
import { verifyCsrf } from "../../../../lib/csrf";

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

  try {
    const result = await enrollTotp(session.userId, session.email);
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/security/2fa/enroll:", err);
    return res.status(500).json({ error: "Erro interno." });
  }
}
