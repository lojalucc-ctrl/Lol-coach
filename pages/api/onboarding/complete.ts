/**
 * POST /api/onboarding/complete
 * Body: { accountId, mainRole, eloObjetivo, tempoDisponivelMinSemana }
 *
 * Recebe as respostas das perguntas 2, 3 e 4 do onboarding (rota main,
 * objetivo de elo, tempo disponível) PARA UMA CONTA ESPECÍFICA (ver
 * sql/006_multi_account_schema.sql — o perfil de coaching agora é por
 * conta de LoL, não por usuário), calcula o ritmo de treino saudável
 * (lib/onboardingService.ts::calcularRitmoSaudavel — nunca aceita o tempo
 * informado de forma literal) e marca essa conta como concluída e ativa.
 * Exige que /api/onboarding/riot-id já tenha rodado antes para essa conta.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { getSession, readSessionToken } from "../../../lib/session";
import { verifyCsrf } from "../../../lib/csrf";
import { validateOnboardingProfileInput } from "../../../lib/validation";
import { getAccount, completeAccountOnboarding } from "../../../lib/riotAccountRepository";
import { calcularRitmoSaudavel } from "../../../lib/onboardingService";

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

  const { accountId, mainRole, eloObjetivo, tempoDisponivelMinSemana } = req.body ?? {};
  if (!accountId || typeof accountId !== "string") {
    return res.status(400).json({ error: "accountId é obrigatório." });
  }

  const validation = validateOnboardingProfileInput({ mainRole, eloObjetivo, tempoDisponivelMinSemana });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.errors[0] });
  }

  const account = await getAccount(accountId, session.userId);
  if (!account) {
    return res.status(409).json({ error: "Conecte uma conta de LoL antes de continuar (etapa 1 do cadastro)." });
  }

  const ritmoSugeridoMinSemana = calcularRitmoSaudavel(Number(tempoDisponivelMinSemana));

  const result = await completeAccountOnboarding(accountId, session.userId, {
    mainRole,
    eloObjetivo,
    tempoDisponivelMinSemana: Number(tempoDisponivelMinSemana),
    ritmoSugeridoMinSemana,
  });

  if (!result.ok) {
    console.error("Falha ao concluir onboarding da conta:", result.error);
    return res.status(500).json({ error: "Erro ao salvar seu perfil. Tente novamente." });
  }

  return res.status(200).json({ ritmoSugeridoMinSemana });
}
