/**
 * GET /api/auth/me — devolve os dados da sessão atual, ou 401 se não
 * estiver autenticado. É o que o painel (pages/index.tsx) chama ao montar
 * para decidir se mostra o dashboard ou redireciona para /login.
 *
 * Desde o onboarding (ver REFACTOR_PLAN.md), também devolve
 * `onboardingCompleted` — uma checagem extra no Supabase, feita aqui
 * (não no cookie de sessão) de propósito: a sessão em si (lib/session.ts)
 * continua guardando só o essencial de autenticação, sem precisar ser
 * reemitida sempre que o estado de onboarding mudar.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { isOnboardingComplete } from "../../../lib/riotAccountRepository";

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

  const onboardingCompleted = await isOnboardingComplete(session.userId);

  return res.status(200).json({
    email: session.email,
    displayName: session.displayName,
    plan: session.plan,
    onboardingCompleted,
  });
}
