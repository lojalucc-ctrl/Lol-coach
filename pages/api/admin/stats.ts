/**
 * GET /api/admin/stats — só acessível por quem tem profiles.is_admin=true
 * (ver lib/adminAuth.ts). Devolve os números que aparecem nos cards do
 * topo de pages/admin/index.tsx.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminAuth";
import { getAdminStats } from "../../../lib/adminStats";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(403).json({ error: "Acesso restrito ao administrador." });
  }

  const stats = await getAdminStats();
  return res.status(200).json(stats);
}
