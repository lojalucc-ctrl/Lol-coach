/**
 * GET /api/security/2fa/status — devolve se o 2FA está ativo para o
 * usuário logado. Lê direto do banco (não fica guardado na sessão) porque
 * é um dado que pode mudar a qualquer momento e precisa estar sempre
 * atualizado quando a tela de configurações é aberta.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../../lib/session";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Não autenticado." });
  }

  const adminClient = getSupabaseAdmin();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("totp_enabled")
    .eq("id", session.userId)
    .single();

  return res.status(200).json({ enabled: profile?.totp_enabled ?? false });
}
