/**
 * Cliente Supabase server-side, usando a service_role key.
 *
 * ATENÇÃO DE SEGURANÇA: a service_role key ignora TODAS as políticas de
 * Row Level Security (ver sql/001_schema.sql). Por isso este módulo:
 *   - Só pode ser importado por código que roda no servidor (API Routes,
 *     Server Components, etc.) — NUNCA em um componente/arquivo que vai
 *     para o bundle do navegador.
 *   - Nunca deve ter a chave usada aqui exposta com o prefixo NEXT_PUBLIC_.
 *
 * NOTA DE VALIDAÇÃO: este arquivo não pôde ser compilado/testado neste
 * ambiente porque a instalação do pacote "@supabase/supabase-js" via npm
 * não é possível aqui (registro bloqueado pela política de rede do
 * sandbox). A sintaxe segue exatamente a API pública documentada do
 * Supabase — rode `npm install @supabase/supabase-js` no projeto real e
 * confirme com `tsc --noEmit` antes de assumir que está 100% correto.
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar definidos nas variáveis de ambiente do servidor."
    );
  }

  cachedClient = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedClient;
}
