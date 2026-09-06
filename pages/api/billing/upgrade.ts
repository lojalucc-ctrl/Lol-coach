/**
 * POST /api/billing/upgrade
 *
 * ⚠️ MOCK — isto NÃO é uma integração de pagamento real. Simula o
 * resultado de um pagamento aprovado, só para dar para validar o
 * comportamento do painel sob o plano pago antes de existir gateway de
 * verdade (Stripe, Mercado Pago, etc.).
 *
 * TODO(pagamento real): substituir esta rota por um webhook do gateway
 * escolhido. Regra de segurança importante para quando isso acontecer:
 * NUNCA liberar o plano pago a partir de uma chamada iniciada pelo
 * cliente como esta — só depois de o próprio gateway confirmar o
 * pagamento no backend (webhook assinado), senão qualquer pessoa com o
 * DevTools aberto poderia "se promover" a pago sem pagar nada.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { mockUpgradeToPaid, ServiceError } from "../../../lib/authService";
import { getSession, readSessionToken, updateSessionsPlan } from "../../../lib/session";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "billing-upgrade" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Não autenticado." });
  }

  try {
    const result = await mockUpgradeToPaid(session.userId);
    await updateSessionsPlan(session.userId, result.plan);
    logSecurityEvent("plan_upgraded", { userId: session.userId, email: session.email, ip, userAgent });
    return res.status(200).json({ plan: result.plan });
  } catch (err) {
    if (err instanceof ServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/billing/upgrade:", err);
    return res.status(500).json({ error: "Erro interno ao processar o upgrade." });
  }
}
