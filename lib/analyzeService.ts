/**
 * Orquestra a busca real de dados na Riot API para o painel do coach:
 * Account -> Summoner -> League -> Match IDs -> Match Detail -> normalização.
 *
 * É a versão "de verdade" do que o proxy.js do mini-simulador fazia — aqui
 * roda dentro da própria API Route do Next.js (pages/api/coach/analyze.ts e
 * pages/api/onboarding/riot-id.ts),
 * então não existe problema de CORS: o navegador fala só com o próprio
 * Next.js, e é o servidor do Next.js que fala com a Riot.
 *
 * Separado da API Route de propósito (mesmo princípio do authService.ts):
 * esta função não conhece Next.js, então dá pra testar chamando ela
 * diretamente e mockando o fetch global — sem precisar simular uma
 * requisição HTTP inteira.
 */
import {
  resolveRegional,
  getAccountByRiotId,
  getSummonerByPuuid,
  getLeagueEntriesByPuuid,
  getMatchIds,
  getMatchDetail,
  getMatchTimeline,
  computeMatchMetrics,
  computeEarlyDeathSec,
} from "./riotApi";
import type { AnalyzeResponseBody, RankInfo } from "./types";

export class AnalyzeError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AnalyzeInput {
  gameName: string;
  tagLine: string;
  platform: string;
  apiKey: string;
  count: number;
  rankedOnly: boolean;
}

export async function analyzeAccount(input: AnalyzeInput): Promise<AnalyzeResponseBody> {
  const regional = resolveRegional(input.platform);

  const account = await getAccountByRiotId(regional, input.gameName, input.tagLine, input.apiKey);
  const summoner = await getSummonerByPuuid(input.platform, account.puuid, input.apiKey);

  let rank: RankInfo | null = null;
  try {
    const entries = await getLeagueEntriesByPuuid(input.platform, account.puuid, input.apiKey);
    const solo = (entries as any[]).find((e) => e.queueType === "RANKED_SOLO_5x5");
    if (solo) {
      rank = { tier: solo.tier, division: solo.rank, lp: solo.leaguePoints, wins: solo.wins, losses: solo.losses };
    }
    // Se `entries` vier vazio ([]), o jogador é unranked em Solo/Duo de
    // verdade — não é erro, `rank` fica null corretamente.
  } catch (err: any) {
    // Erro real (rede, 401, 403, 500...) — logamos para dar pra
    // diagnosticar, mas não travamos a análise inteira por causa do elo.
    console.error(`Falha ao buscar league entries por PUUID (status ${err?.status ?? "desconhecido"}):`, err?.message ?? err);
  }

  let matchIds = await getMatchIds(regional, account.puuid, input.count, input.rankedOnly, input.apiKey);
  if (matchIds.length === 0 && input.rankedOnly) {
    matchIds = await getMatchIds(regional, account.puuid, input.count, false, input.apiKey);
  }
  if (matchIds.length === 0) {
    throw new AnalyzeError(404, "Nenhuma partida encontrada para esse Riot ID nessa região/fila.");
  }

  // "Mais recentes" = as primeiras da lista ANTES da ordenação abaixo —
  // getMatchIds já devolve nessa ordem (mais nova primeiro), é assim que
  // a Riot devolve por padrão nesse endpoint.
  const EARLY_DEATH_SAMPLE_SIZE = 5;

  const matches = [];
  for (let i = 0; i < matchIds.length; i++) {
    const id = matchIds[i];
    const detail = await getMatchDetail(regional, id, input.apiKey);
    const normalized = computeMatchMetrics(detail, account.puuid);
    if (!normalized) continue;

    if (i < EARLY_DEATH_SAMPLE_SIZE) {
      try {
        const timeline = await getMatchTimeline(regional, id, input.apiKey);
        normalized.earlyDeathSec = computeEarlyDeathSec(detail, timeline, account.puuid);
      } catch (err) {
        // Não quebra a análise inteira por causa de UMA partida sem
        // timeline disponível (a própria Riot documenta que nem toda
        // partida tem) — só essa métrica específica fica ausente.
        console.error(`Falha ao buscar timeline da partida ${id} (métrica de morte cedo pulada):`, err);
      }
    }

    matches.push(normalized);
  }
  matches.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return {
    account: {
      gameName: account.gameName,
      tagLine: account.tagLine,
      level: summoner.summonerLevel,
      puuid: account.puuid,
      profileIconId: summoner.profileIconId,
    },
    rank,
    matches,
  };
}
