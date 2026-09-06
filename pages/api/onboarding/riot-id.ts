/**
 * POST /api/onboarding/riot-id
 * Body: { gameName, tagLine, platform }
 *
 * Vincula uma nova conta de LoL ao usuário logado — busca na Riot API,
 * cria uma linha em `riot_accounts` (ver sql/006_multi_account_schema.sql)
 * e devolve os dados já processados para a sequência de "flashes" (elo,
 * rotas e campeões mais jogados, insight).
 *
 * Esta é a MESMA ação tanto no onboarding da primeira conta quanto em
 * "adicionar outra conta" depois (ver PROJECT_LOG.md, "MULTIPLAS CONTAS DE
 * LOL POR USUARIO") — o frontend é quem decide o texto/fluxo em volta,
 * este endpoint só cuida de vincular a conta.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { analyzeAccount, AnalyzeError } from "../../../lib/analyzeService";
import { validateRiotIdInput } from "../../../lib/validation";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { addAccount } from "../../../lib/riotAccountRepository";
import { saveMatches } from "../../../lib/matchRepository";
import { buildOnboardingFlash } from "../../../lib/onboardingService";
import type { OnboardingRiotIdResponseBody } from "../../../lib/types";

// Amostra de partidas usada só para os flashes do onboarding — não precisa
// ser tão grande quanto uma análise completa do dashboard, só o suficiente
// para identificar rotas/campeões recorrentes e um primeiro insight.
const ONBOARDING_MATCH_COUNT = 15;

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
    return res.status(401).json({ error: "Faça login para continuar." });
  }

  const { gameName, tagLine, platform } = req.body ?? {};
  const validation = validateRiotIdInput({ gameName, tagLine, platform });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0] });
  }

  const apiKey = process.env.RIOT_API_KEY_DEV;
  if (!apiKey) {
    console.error("RIOT_API_KEY_DEV não está configurada no .env.local do servidor.");
    return res.status(500).json({ error: "Chave da Riot não configurada no servidor. Avise quem administra o projeto." });
  }

  try {
    const result = await analyzeAccount({
      gameName: gameName.trim(),
      tagLine: tagLine.trim(),
      platform,
      apiKey,
      count: ONBOARDING_MATCH_COUNT,
      rankedOnly: true,
    });

    const added = await addAccount(session.userId, {
      gameName: result.account.gameName,
      tagLine: result.account.tagLine,
      region: platform,
      puuid: result.account.puuid,
    });

    if (!added.ok) {
      // Duplicidade é um erro do USUÁRIO (essa conta já está vinculada em
      // algum lugar), não um erro de servidor — 409 é mais correto que 500.
      return res.status(added.duplicate ? 409 : 500).json({ error: added.error });
    }

    // Já aproveita para guardar as partidas buscadas nessa conta recém-criada.
    const saveResult = await saveMatches(session.userId, added.account.id, result.matches);
    if (!saveResult.saved) {
      console.error("Falha ao salvar partidas no onboarding:", saveResult.error);
    }

    const flash = buildOnboardingFlash(result.rank, result.matches);

    const body: OnboardingRiotIdResponseBody = { accountId: added.account.id, account: result.account, rank: result.rank, flash };
    return res.status(200).json(body);
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/onboarding/riot-id:", err);
    return res.status(500).json({ error: "Erro interno ao buscar sua conta na Riot." });
  }
}
