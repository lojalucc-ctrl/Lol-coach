/**
 * GET /api/csrf
 *
 * Garante que o cookie de CSRF existe, gerando um novo se ainda não
 * tiver. Chamado uma vez ao carregar páginas com formulário (login,
 * cadastro, esqueci senha) — ver lib/apiClient.ts::ensureCsrfCookie.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { generateCsrfToken, setCsrfCookie, readCsrfCookie } from "../../lib/csrf";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  let token = readCsrfCookie(req);
  if (!token) {
    token = generateCsrfToken();
    setCsrfCookie(res, token);
  }

  return res.status(200).json({ ok: true });
}
