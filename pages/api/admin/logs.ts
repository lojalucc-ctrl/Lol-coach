/**
 * GET /api/admin/logs?limit=100 — só acessível por quem tem
 * profiles.is_admin=true. Devolve os eventos mais recentes de
 * security_events, do mais novo para o mais antigo.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminAuth";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(403).json({ error: "Acesso restrito ao administrador." });
  }

  const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
  const limit = Math.min(500, Math.max(1, Number(limitParam) || 100));

  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from("security_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Erro ao buscar security_events:", error);
    return res.status(500).json({ error: "Erro ao buscar logs." });
  }

  return res.status(200).json({ events: data ?? [] });
}
