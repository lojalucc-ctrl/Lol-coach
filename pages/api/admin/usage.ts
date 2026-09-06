/**
 * GET /api/admin/usage — só acessível por quem tem profiles.is_admin=true.
 * Ver lib/usageTracking.ts para a explicação de por que isso é
 * "links diretos + métricas calculadas por nós", não uma % automática.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminAuth";
import { getUsageOverview } from "../../../lib/usageTracking";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(403).json({ error: "Acesso restrito ao administrador." });
  }

  const usage = await getUsageOverview();
  return res.status(200).json({ usage });
}
