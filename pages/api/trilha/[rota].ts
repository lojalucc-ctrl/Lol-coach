/**
 * GET /api/trilha/[rota]
 * Devolve a Trilha de Aprendizado completa daquela rota (conceitos reais
 * de lib/knowledge/, agrupados por nível) + o progresso salvo do usuário
 * nela. Uma chamada só — o frontend não precisa combinar duas respostas.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { buildTrilhaAprendizado } from "../../../lib/knowledge";
import { getTrilhaProgresso } from "../../../lib/trilhaProgressoRepository";
import type { Role } from "../../../lib/types";

const VALID_ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Faça login para ver a trilha de aprendizado." });
  }

  const rota = String(req.query.rota ?? "").toUpperCase();
  if (!VALID_ROLES.includes(rota as Role)) {
    return res.status(400).json({ error: "Rota inválida." });
  }

  const trilha = buildTrilhaAprendizado(rota as Role);
  const progresso = await getTrilhaProgresso(session.userId, rota as Role);

  return res.status(200).json({ trilha, progresso });
}
