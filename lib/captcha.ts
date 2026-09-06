/**
 * Verificação de CAPTCHA usando Cloudflare Turnstile — escolhido em vez
 * do reCAPTCHA por ser gratuito, mais respeitoso de privacidade (não
 * depende de cookies de rastreamento do Google), e por não precisar de
 * SDK/pacote npm: a verificação é só uma chamada HTTP simples.
 *
 * Como funciona: o widget no formulário (pages/login.tsx,
 * pages/forgot-password.tsx) gera um token depois que o usuário resolve
 * o desafio (geralmente invisível, sem quebra-cabeça). Esse token vem
 * junto no corpo da requisição de cadastro/recuperação — esta função
 * confere esse token com a Cloudflare antes de prosseguir.
 *
 * DECISÃO DE DESIGN (documentada, não escondida): se as variáveis de
 * ambiente do Turnstile não estiverem configuradas, a verificação é
 * PULADA (não bloqueia o cadastro) — só um aviso no log do servidor. Isso
 * é de propósito para não travar o ambiente de desenvolvimento antes de
 * alguém configurar uma conta Cloudflare. **Antes de produção de
 * verdade, as variáveis precisam estar configuradas** — sem isso, não há
 * proteção nenhuma contra bots, mesmo com o código pronto.
 *
 * NOTA DE VALIDAÇÃO: a chamada de rede real à Cloudflare não pôde ser
 * testada neste ambiente (sem acesso à internet do projeto real). A
 * lógica de decisão (token presente/ausente, resposta success/failure)
 * foi testada com fetch mockado — ver __tests__/captcha.test.ts.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface CaptchaCheckResult {
  passed: boolean;
  reason?: string;
}

export async function verifyCaptcha(token: string | undefined, remoteIp?: string): Promise<CaptchaCheckResult> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;

  if (!secretKey) {
    console.warn(
      "[captcha] TURNSTILE_SECRET_KEY não configurada — verificação de CAPTCHA pulada. " +
        "Configure antes de ir para produção (ver README.md)."
    );
    return { passed: true, reason: "captcha_not_configured" };
  }

  if (!token) {
    return { passed: false, reason: "missing_token" };
  }

  try {
    const body = new URLSearchParams({ secret: secretKey, response: token });
    if (remoteIp) body.set("remoteip", remoteIp);

    const res = await fetch(VERIFY_URL, { method: "POST", body });
    const data = await res.json();

    if (!data.success) {
      return { passed: false, reason: (data["error-codes"] || []).join(",") || "verification_failed" };
    }
    return { passed: true };
  } catch (err) {
    console.error("[captcha] Erro ao verificar com a Cloudflare:", err);
    // Falha de rede na verificação: por segurança, NÃO deixa passar.
    return { passed: false, reason: "verification_request_failed" };
  }
}
