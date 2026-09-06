/**
 * Camada de acesso à Riot Games API.
 *
 * As funções de fetch (getAccountByRiotId, getMatchDetail, etc.) só devem
 * ser chamadas do lado servidor (API Routes) — nunca do navegador, tanto
 * por causa do CORS (a Riot não libera chamadas diretas do navegador)
 * quanto para nunca expor a chave de API no cliente.
 *
 * computeMatchMetrics é pura (sem I/O) de propósito: é a peça que a suíte
 * de testes cobre com mais detalhe, porque é onde a maior parte dos bugs
 * silenciosos apareceria (divisão por zero, campo ausente, etc.).
 */
import type { NormalizedMatch, Role } from "./types";

export interface RegionInfo {
  platform: string;
  regional: "americas" | "asia" | "europe" | "sea";
  label: string;
}

export const REGIONS: RegionInfo[] = [
  { platform: "br1", regional: "americas", label: "Brasil (BR1)" },
  { platform: "na1", regional: "americas", label: "América do Norte (NA1)" },
  { platform: "la1", regional: "americas", label: "LAN (LA1)" },
  { platform: "la2", regional: "americas", label: "LAS (LA2)" },
  { platform: "euw1", regional: "europe", label: "Europa Ocidental (EUW1)" },
  { platform: "eun1", regional: "europe", label: "Europa Nórdica/Leste (EUN1)" },
  { platform: "tr1", regional: "europe", label: "Turquia (TR1)" },
  { platform: "ru", regional: "europe", label: "Rússia (RU)" },
  { platform: "kr", regional: "asia", label: "Coreia (KR)" },
  { platform: "jp1", regional: "asia", label: "Japão (JP1)" },
  { platform: "oc1", regional: "sea", label: "Oceania (OC1)" },
];

export function resolveRegional(platform: string): RegionInfo["regional"] {
  const found = REGIONS.find((r) => r.platform === platform);
  if (!found) throw new Error(`Plataforma desconhecida: ${platform}`);
  return found.regional;
}

/**
 * Confere que `platform` é exatamente um dos valores da lista REGIONS
 * antes de deixar ele entrar numa URL. Isso existe como uma segunda
 * camada de defesa (defense in depth): mesmo que uma chamada futura
 * esqueça de passar primeiro por resolveRegional(), as funções que
 * constroem URLs abaixo continuam se recusando a montar uma URL para um
 * host que não seja realmente da Riot — evita que uma string arbitrária
 * vá parar no hostname da requisição (um tipo de SSRF).
 */
function assertValidPlatform(platform: string): void {
  if (!REGIONS.some((r) => r.platform === platform)) {
    throw new Error(`Plataforma inválida: ${platform}`);
  }
}

const VALID_ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];

/**
 * Transforma a resposta bruta de GET /lol/match/v5/matches/{matchId} no
 * formato normalizado usado pelo resto do produto. Retorna null se o
 * puuid informado não aparece entre os participantes daquela partida.
 */
/** Janela considerada "morte cedo" — primeiro minuto de jogo. */
export const EARLY_DEATH_WINDOW_MS = 60_000;

/**
 * Calcula se (e quando) o jogador morreu dentro do primeiro minuto,
 * usando os eventos com timestamp exato da TIMELINE (não do detalhe da
 * partida, que só tem o placar final — ver getMatchTimeline acima).
 * Função pura: recebe os dois JSONs já buscados, não faz rede.
 *
 * A timeline identifica jogadores por `participantId` (1-10), não por
 * puuid — o mapeamento vem de `matchJson.metadata.participants`, que já
 * lista os puuids na MESMA ORDEM (índice+1 = participantId). Não precisa
 * de nenhuma chamada extra só pra esse mapeamento.
 *
 * Devolve o segundo exato da morte mais cedo dentro da janela, ou null
 * se o jogador não morreu no primeiro minuto (ou se a timeline não tinha
 * dado suficiente pra saber).
 */
export function computeEarlyDeathSec(matchJson: any, timelineJson: any, puuid: string): number | null {
  const participantPuuids: string[] = matchJson?.metadata?.participants ?? [];
  const participantIndex = participantPuuids.indexOf(puuid);
  if (participantIndex === -1) return null;
  const participantId = participantIndex + 1;

  const frames = timelineJson?.info?.frames ?? [];
  let earliestMs: number | null = null;
  for (const frame of frames) {
    for (const event of frame.events ?? []) {
      if (event?.type === "CHAMPION_KILL" && event?.victimId === participantId && event?.timestamp <= EARLY_DEATH_WINDOW_MS) {
        if (earliestMs === null || event.timestamp < earliestMs) earliestMs = event.timestamp;
      }
    }
  }
  return earliestMs === null ? null : Math.round(earliestMs / 1000);
}

export function computeMatchMetrics(matchJson: any, puuid: string): NormalizedMatch | null {
  const info = matchJson?.info;
  const participants: any[] = info?.participants ?? [];
  const p = participants.find((pp) => pp.puuid === puuid);
  if (!p) return null;

  const durationMin = Math.max(info.gameDuration, 1) / 60;
  const csMin = ((p.totalMinionsKilled ?? 0) + (p.neutralMinionsKilled ?? 0)) / durationMin;
  const kda = (p.kills + p.assists) / Math.max(1, p.deaths);

  let killPart: number;
  if (p.challenges && typeof p.challenges.killParticipation === "number") {
    killPart = p.challenges.killParticipation;
  } else {
    const teamKills = participants.filter((pp) => pp.teamId === p.teamId).reduce((s, pp) => s + (pp.kills ?? 0), 0);
    killPart = teamKills > 0 ? (p.kills + p.assists) / teamKills : 0;
  }

  const rawRole = p.teamPosition || p.individualPosition || "MIDDLE";
  const role: Role = (VALID_ROLES as string[]).includes(rawRole) ? (rawRole as Role) : "MIDDLE";

  const ts = info.gameEndTimestamp ?? info.gameCreation ?? Date.now();

  return {
    matchId: matchJson.metadata.matchId,
    date: new Date(ts).toISOString(),
    durationSec: info.gameDuration,
    win: !!p.win,
    champion: p.championName,
    role,
    csMin,
    vision: p.visionScore ?? 0,
    kda,
    killPart,
    deaths: p.deaths,
    kills: p.kills,
    assists: p.assists,
  };
}

// ---------------------------------------------------------------------------
// Funções de fetch (server-only). Não têm teste unitário direto aqui porque
// dependem de rede real — a cobertura delas vem de teste de integração
// (mockando fetch) na API Route que as orquestra (ver pages/api/coach/analyze.ts).
// ---------------------------------------------------------------------------

async function riotFetch(url: string, apiKey: string): Promise<any> {
  const res = await fetch(url, { headers: { "X-Riot-Token": apiKey } });
  if (res.status === 429) {
    const retryAfter = parseInt(res.headers.get("Retry-After") ?? "2", 10);
    await new Promise((r) => setTimeout(r, (retryAfter + 0.2) * 1000));
    return riotFetch(url, apiKey);
  }
  if (!res.ok) {
    const err: any = new Error("HTTP_" + res.status);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function getAccountByRiotId(regional: string, gameName: string, tagLine: string, apiKey: string) {
  const url = `https://${regional}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
  return riotFetch(url, apiKey);
}

export async function getSummonerByPuuid(platform: string, puuid: string, apiKey: string) {
  assertValidPlatform(platform);
  const url = `https://${platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${puuid}`;
  return riotFetch(url, apiKey);
}

/**
 * Busca as entradas de liga (elo) por PUUID.
 *
 * IMPORTANTE: o endpoint antigo `/lol/league/v4/entries/by-summoner/{id}`
 * foi REMOVIDO pela Riot em 20/06/2025 (anúncio oficial da DevRel), junto
 * com vários outros endpoints baseados em summonerId/accountId — a
 * resposta do summoner-v4 nem devolve mais o campo `id` para várias
 * contas. Esta é a versão atual, baseada em PUUID.
 */
export async function getLeagueEntriesByPuuid(platform: string, puuid: string, apiKey: string) {
  assertValidPlatform(platform);
  const url = `https://${platform}.api.riotgames.com/lol/league/v4/entries/by-puuid/${puuid}`;
  return riotFetch(url, apiKey);
}

export async function getMatchIds(regional: string, puuid: string, count: number, rankedOnly: boolean, apiKey: string): Promise<string[]> {
  let url = `https://${regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=${count}`;
  if (rankedOnly) url += "&queue=420";
  return riotFetch(url, apiKey);
}

export async function getMatchDetail(regional: string, matchId: string, apiKey: string) {
  const url = `https://${regional}.api.riotgames.com/lol/match/v5/matches/${matchId}`;
  return riotFetch(url, apiKey);
}

/**
 * Endpoint SEPARADO do detalhe da partida — mesmo matchId, dado diferente:
 * eventos com timestamp exato (quem morreu, quando), não só o placar
 * final. Usado só pra métrica de "morte cedo" (ver computeEarlyDeathSec
 * abaixo), e só nas partidas mais recentes (ver
 * lib/analyzeService.ts::EARLY_DEATH_SAMPLE_SIZE) — cada chamada aqui é
 * uma requisição A MAIS à Riot além do detalhe normal, então buscar isso
 * pra todas as partidas dobraria o uso da chave à toa.
 *
 * "Not all matches have timeline data" (documentado pela própria Riot)
 * — quem chama isso precisa tratar falha sem quebrar o resto da análise.
 */
export async function getMatchTimeline(regional: string, matchId: string, apiKey: string) {
  const url = `https://${regional}.api.riotgames.com/lol/match/v5/matches/${matchId}/timeline`;
  return riotFetch(url, apiKey);
}
