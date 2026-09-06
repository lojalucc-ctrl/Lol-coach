/**
 * Cliente Supabase server-side com a chave anônima (anon key) — usado
 * especificamente para signInWithPassword.
 *
 * Por que um client separado do supabaseAdmin.ts: verificar senha no login
 * é uma operação de autenticação normal, não uma operação administrativa.
 * Usar a anon key aqui (em vez da service_role) mantém esse fluxo sujeito
 * às mesmas proteções padrão do Supabase Auth (rate limiting, etc.) que
 * qualquer cliente comum teria — a service_role fica reservada só para
 * operações que realmente precisam ignorar RLS (criar usuário, ler plano).
 *
 * Mesma nota de validação do supabaseAdmin.ts: sintaxe segue a API pública
 * do Supabase, mas não pôde ser compilada neste ambiente (sem acesso ao
 * npm para instalar @supabase/supabase-js).
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

export function getSupabasePublic(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error("SUPABASE_URL e SUPABASE_ANON_KEY precisam estar definidos nas variáveis de ambiente.");
  }

  cachedClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedClient;
}
