/**
 * POST /api/auth/signup
 * Body: { displayName: string, email: string, password: string }
 *
 * Usa o Supabase Auth de verdade (lib/authService.ts). Desde esta etapa,
 * o cadastro NÃO cria sessão na hora — o Supabase manda um e-mail de
 * confirmação de verdade, e só depois que o usuário clicar no link (ver
 * pages/auth/callback.tsx + /api/auth/confirm-callback) é que a sessão é
 * criada. A resposta aqui só avisa "cadastro criado, confira seu e-mail".
 *
 * NOTA DE VALIDAÇÃO: não pôde ser executado neste ambiente (sem Next.js
 * nem @supabase/supabase-js instalados via npm) — mas a lógica de
 * validação/rate limit que ele chama foi testada de verdade, ver
 * __tests__/. Teste você mesmo o fluxo real depois de configurar o
 * Supabase (ver README.md).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { signUp, ServiceError } from "../../../lib/authService";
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
    logSecurityEvent("csrf_rejected", { ip, userAgent, reason: "signup" });
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const { displayName, email, password, captchaToken } = req.body ?? {};

  try {
    const result = await signUp({ displayName, email, password }, { ip, captchaToken });
    logSecurityEvent("signup_success", { email: result.email, ip });
    return res.status(201).json(result); // { needsEmailConfirmation, email }
  } catch (err) {
    if (err instanceof ServiceError) {
      logSecurityEvent("signup_failed", { email, ip, reason: err.message });
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    console.error("Erro inesperado em /api/auth/signup:", err);
    return res.status(500).json({ error: "Erro interno ao criar a conta." });
  }
}
