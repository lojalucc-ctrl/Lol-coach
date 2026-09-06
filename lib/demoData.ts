/**
 * Dados de demonstração — mesma narrativa usada no mini-simulador HTML:
 * jogador Prata com farm/KDA ok e uma lacuna clara de visão, para exercitar
 * todos os estados visuais do painel (chip verde, chip vermelho, plano de
 * treino não-vazio) sem precisar de chave de API nem conexão de rede.
 */
import type { AccountInfo, NormalizedMatch, RankInfo, Role } from "./types";

export const demoAccount: AccountInfo = { gameName: "Exemplo", tagLine: "BR1", level: 134, puuid: "demo-puuid-000", profileIconId: 29 };
export const demoRank: RankInfo = { tier: "SILVER", division: "II", lp: 45, wins: 42, losses: 38 };

const ROLES: Role[] = ["MIDDLE", "MIDDLE", "MIDDLE", "TOP", "MIDDLE", "JUNGLE", "MIDDLE", "MIDDLE", "MIDDLE", "MIDDLE"];
const CHAMPS = ["Ahri", "Ahri", "Zed", "Garen", "Syndra", "Lillia", "Ahri", "Yone", "Zed", "Ahri"];
const CS_MIN = [6.4, 5.8, 7.1, 4.9, 6.0, 5.2, 6.8, 5.5, 6.2, 6.9];
const VISION = [22, 18, 27, 24, 20, 26, 19, 23, 21, 25];
const KILLS = [5, 3, 7, 2, 4, 6, 3, 5, 4, 6];
const DEATHS = [4, 6, 3, 7, 5, 4, 6, 5, 4, 3];
const ASSISTS = [6, 4, 8, 3, 5, 7, 4, 6, 5, 7];
const WIN = [true, false, true, false, true, true, false, true, false, true];
const DURATION = [1680, 1550, 1720, 1490, 1610, 1580, 1640, 1690, 1530, 1700];

function buildDemoMatches(now: number = Date.now()): NormalizedMatch[] {
  return CS_MIN.map((cs, i) => {
    const kills = KILLS[i];
    const deaths = DEATHS[i];
    const assists = ASSISTS[i];
    return {
      matchId: `DEMO_${i}`,
      date: new Date(now - (CS_MIN.length - i) * 2 * 24 * 3600 * 1000).toISOString(),
      durationSec: DURATION[i],
      win: WIN[i],
      champion: CHAMPS[i],
      role: ROLES[i],
      csMin: cs,
      vision: VISION[i],
      kda: (kills + assists) / Math.max(1, deaths),
      killPart: Math.min(0.9, (kills + assists) / (kills + deaths + assists + 3)),
      deaths,
      kills,
      assists,
    };
  });
}

export const demoMatches: NormalizedMatch[] = buildDemoMatches();
