/**
 * Log de eventos de segurança — grava em security_events (Supabase). Usado
 * pelas rotas de autenticação/CSRF para alimentar o painel do dono
 * (pages/admin/index.tsx).
 *
 * Princípio importante (mesmo de lib/matchRepository.ts::saveMatches):
 * NUNCA lança erro. Um problema ao gravar o log não pode derrubar o
 * login/cadastro do usuário — só fica registrado no console do servidor.
 *
 * O cliente Supabase é injetável (mesmo padrão de matchRepository.ts) para
 * dar para testar sem rede real.
 */
import { getSupabaseAdmin } from "./supabaseAdmin";

export type SecurityEventType =
  | "login_success"
  | "login_failed"
  | "login_rate_limited"
  | "login_2fa_pending"
  | "login_2fa_success"
  | "login_2fa_failed"
  | "logout"
  | "signup_success"
  | "signup_failed"
  | "signup_rate_limited"
  | "email_confirmed"
  | "password_reset_requested"
  | "password_reset_completed"
  | "plan_upgraded"
  | "csrf_rejected"
  | "captcha_failed"
  | "two_factor_enabled"
  | "two_factor_disabled"
  | "account_deleted";

export interface SecurityEventInput {
  email?: string;
  userId?: string;
  ip?: string;
  userAgent?: string;
  reason?: string;
  [key: string]: unknown;
}

export async function logSecurityEvent(
  eventType: SecurityEventType,
  input: SecurityEventInput = {},
  client = getSupabaseAdmin()
): Promise<void> {
  const { email, userId, ip, userAgent, ...metadata } = input;

  try {
    const { error } = await client.from("security_events").insert({
      event_type: eventType,
      user_id: userId ?? null,
      email: email ?? null,
      ip: ip ?? null,
      user_agent: userAgent ?? null,
      metadata: Object.keys(metadata).length > 0 ? metadata : null,
    });
    if (error) {
      console.error(`[securityLog] Falha ao gravar evento "${eventType}":`, error);
    }
  } catch (err) {
    console.error(`[securityLog] Erro inesperado ao gravar evento "${eventType}":`, err);
  }
}
