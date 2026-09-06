/**
 * Confere se a sessão atual pertence a um administrador (dono do
 * produto) — usado pelas rotas de pages/api/admin/*.ts.
 *
 * DECISÃO DE DESIGN: consulta profiles.is_admin FRESCO no banco a cada
 * chamada, em vez de confiar num campo guardado na sessão. Isso evita um
 * bug de privilégio obsoleto: se um dia você revogar o acesso de admin de
 * alguém direto no banco, isso vale na hora — não precisa esperar a
 * sessão antiga expirar ou a pessoa deslogar.
 *
 * Não existe NENHUMA rota que deixe um usuário virar admin sozinho — a
 * única forma de conceder isso é você mesmo, editando a coluna is_admin
 * direto no Table Editor do Supabase (ver sql/003_security_and_admin_schema.sql).
 */
import { getSession, readSessionToken } from "./session";
import { getSupabaseAdmin } from "./supabaseAdmin";

export interface AdminSession {
  userId: string;
  email: string;
  displayName: string;
}

export async function requireAdmin(
  req: { headers: any; cookies?: Partial<Record<string, string>> },
  supabaseClient = getSupabaseAdmin(),
  redisClient?: Parameters<typeof getSession>[1]
): Promise<AdminSession | null> {
  const token = readSessionToken(req as any);
  const session = await getSession(token, redisClient);
  if (!session) return null;

  const { data, error } = await supabaseClient.from("profiles").select("is_admin").eq("id", session.userId).single();
  if (error || !data?.is_admin) return null;

  return { userId: session.userId, email: session.email, displayName: session.displayName };
}
