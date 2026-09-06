/**
 * POST /api/trilha/quiz
 * Body: { rota, nivel, pontuacao, totalPerguntas }
 * Grava o resultado do autoteste de um nível da Trilha de Aprendizado.
 * NÃO trava nada — todo nível continua acessível independente do
 * resultado (ver sql/010_trilha_progresso_schema.sql pro porquê).
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { saveTrilhaProgresso } from "../../../lib/trilhaProgressoRepository";
import type { Role } from "../../../lib/types";

const VALID_ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }

  if (!verifyCsrf(req)) {
    return res.status(403).json({ error: "Token CSRF inválido ou ausente. Recarregue a página e tente de novo." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Faça login para salvar seu progresso." });
  }

  const { rota, nivel, pontuacao, totalPerguntas } = req.body ?? {};

  if (!VALID_ROLES.includes(rota)) {
    return res.status(400).json({ error: "Rota inválida." });
  }
  if (![1, 2, 3, 4].includes(nivel)) {
    return res.status(400).json({ error: "Nível inválido." });
  }
  if (typeof pontuacao !== "number" || typeof totalPerguntas !== "number" || pontuacao < 0 || pontuacao > totalPerguntas) {
    return res.status(400).json({ error: "Pontuação inválida." });
  }

  const result = await saveTrilhaProgresso(session.userId, rota as Role, nivel, pontuacao, totalPerguntas);
  if (!result.ok) {
    console.error("Falha ao salvar trilha_progresso:", result.error);
    return res.status(500).json({ error: "Não foi possível salvar seu progresso agora." });
  }

  return res.status(200).json({ ok: true });
}
