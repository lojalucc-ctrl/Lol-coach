/**
 * GET /api/coach/analyze
 *
 * Analisa a CONTA DE LOL ATIVA do usuário logado (ver
 * sql/006_multi_account_schema.sql e lib/riotAccountRepository.ts) — nunca
 * recebe gameName/tagLine/platform do cliente. Trocar de conta é feito
 * separadamente via POST /api/accounts/switch; este endpoint só analisa
 * a que estiver selecionada no momento.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { analyzeAccount, AnalyzeError } from "../../../lib/analyzeService";
import { clampMatchCount } from "../../../lib/planGate";
import { getSession, readSessionToken } from "../../../lib/session";
import { getActiveAccount, updateEloObjetivo } from "../../../lib/riotAccountRepository";
import { saveMatches } from "../../../lib/matchRepository";
import { getNextBenchmark, mostFrequentRole, isGoalAchieved, nextGoalTier, detectLosingStreak } from "../../../lib/businessRules";
import { getEliteBenchmark } from "../../../lib/roleBenchmarkRepository";
import { tierLabel } from "../../../lib/metricMeta";

const DEFAULT_MATCH_COUNT = 20;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  const token = readSessionToken(req);
  const session = await getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Faça login para ver seu painel." });
  }

  const account = await getActiveAccount(session.userId);
  if (!account) {
    return res.status(409).json({ error: "Conclua o cadastro (onboarding) antes de acessar o painel.", onboardingRequired: true });
  }

  const apiKey = process.env.RIOT_API_KEY_DEV;
  if (!apiKey) {
    console.error("RIOT_API_KEY_DEV não está configurada no .env.local do servidor.");
    return res.status(500).json({ error: "Chave da Riot não configurada no servidor. Avise quem administra o projeto." });
  }

  const safeCount = clampMatchCount(session.plan, DEFAULT_MATCH_COUNT);

  try {
    const result = await analyzeAccount({
      gameName: account.riotGameName,
      tagLine: account.riotTagLine,
      platform: account.riotRegion,
      apiKey,
      count: safeCount,
      rankedOnly: true,
    });

    const saveResult = await saveMatches(session.userId, account.id, result.matches);
    if (!saveResult.saved) {
      console.error("Falha ao salvar partidas no Supabase:", saveResult.error);
    }

    // Busca o benchmark de elite real pra ESSE bracket específico (o
    // "próximo elo" do usuário) — desde 25/08/2026 já não é mais só o
    // topo, cada bracket pode ter dado real coletado independentemente
    // (ver lib/businessRules.ts::BRACKET_ELO_REFERENCIA).
    const tier = result.rank?.tier ?? "IRON";
    const nextBracket = getNextBenchmark(tier);
    const mainRole = mostFrequentRole(result.matches);
    const eliteBenchmark = await getEliteBenchmark(mainRole, nextBracket.id);

    // Parabenização automática: se o jogador já alcançou (ou passou) o
    // objetivo de elo que ele mesmo definiu no onboarding, atualiza
    // sozinho pro próximo objetivo (o bracket de cima) e avisa o
    // frontend pra mostrar a comemoração — ver PROJECT_LOG.md
    // ("PARABENIZAÇÃO AUTOMÁTICA AO ALCANÇAR A META").
    //
    // LIMITAÇÃO CONHECIDA: no teto (Mestre+), não tem bracket acima pra
    // subir — então se o objetivo já É Mestre+ e o jogador alcança
    // Challenger de verdade, a comemoração não dispara (não temos uma
    // tabela de histórico de conquistas pra saber se essa conquista
    // específica já foi comemorada antes, e sem isso, permitir comemorar
    // de novo aqui repetiria a cada carregamento de página). Ficou um
    // caso raro (poucos jogadores chegam a Challenger) aceito como
    // trade-off — resolver direito é trabalho futuro.
    let goalAchieved: { previousGoalLabel: string; newGoalLabel: string } | null = null;
    if (account.eloObjetivo && isGoalAchieved(tier, account.eloObjetivo)) {
      const novoObjetivo = nextGoalTier(account.eloObjetivo);
      // Só grava/comemora se o novo objetivo for de fato diferente do
      // antigo — evita repetir a festa a cada carregamento de página
      // depois que o usuário já está no teto (Mestre+ não sobe mais).
      if (novoObjetivo !== account.eloObjetivo) {
        const updateResult = await updateEloObjetivo(account.id, session.userId, novoObjetivo);
        if (updateResult.ok) {
          goalAchieved = { previousGoalLabel: tierLabel(account.eloObjetivo), newGoalLabel: tierLabel(novoObjetivo) };
        } else {
          console.error("Falha ao atualizar elo_objetivo após conquista:", updateResult.error);
        }
      }
    }

    return res.status(200).json({
      ...result,
      accountId: account.id,
      apelido: account.apelido,
      eliteBenchmark,
      goalAchieved,
      tiltSignal: detectLosingStreak(result.matches),
    });
  } catch (err) {
    if (err instanceof AnalyzeError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error("Erro inesperado em /api/coach/analyze:", err);
    return res.status(500).json({ error: "Erro interno ao analisar sua conta." });
  }
}
