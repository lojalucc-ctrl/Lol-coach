/**
 * URLs de imagens oficiais da Riot — campeões, ícones de invocador (via
 * Data Dragon, a CDN oficial deles) e emblemas de elo (via Community
 * Dragon, que espelha assets do PRÓPRIO jogo sob a política "Legal
 * Jibber Jabber" da Riot — https://www.riotgames.com/en/legal). Isso é
 * bem diferente do que já revertemos duas vezes com U.GG: aqui não é
 * raspar o produto/análise de um concorrente, é usar os assets brutos
 * do próprio jogo, de uma fonte que a Riot já sabe que existe e tolera.
 *
 * Todas as funções aqui são puras (só montam string, não fazem rede) —
 * fácil de testar sem mock nenhum.
 */
const DDRAGON_CDN = "https://ddragon.leagueoflegends.com/cdn";
const RANKED_EMBLEM_BASE = "https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests";

/**
 * Ícone quadrado do campeão (Data Dragon). `championName` precisa ser o
 * `championName` cru que a própria Riot devolve no Match-V5 (ex.: "Ahri",
 * "MonkeyKing" pro Wukong) — é já o ID que o Data Dragon espera, sem
 * conversão nenhuma necessária na esmagadora maioria dos campeões.
 */
export function getChampionIconUrl(championName: string, ddragonVersion: string): string {
  return `${DDRAGON_CDN}/${ddragonVersion}/img/champion/${championName}.png`;
}

/** Ícone de invocador escolhido pelo jogador (Data Dragon). */
export function getProfileIconUrl(profileIconId: number, ddragonVersion: string): string {
  return `${DDRAGON_CDN}/${ddragonVersion}/img/profileicon/${profileIconId}.png`;
}

/** Mapa do Summoner's Rift — Data Dragon documenta oficialmente esse
 * caminho (map11 = Summoner's Rift, confirmado via
 * developer.riotgames.com). Usado como fundo real do mapa interativo da
 * trilha de aprendizado, em vez de um mapa desenhado à mão. */
export function getMapImageUrl(ddragonVersion: string): string {
  return `${DDRAGON_CDN}/${ddragonVersion}/img/map/map11.png`;
}

/** Arte de fundo do campeão (splash art) — usada no banner do dashboard.
 * Diferente do ícone quadrado, splash art no Data Dragon NÃO é
 * versionada (mesmo padrão já usado em pages/login.tsx pro Jinx da tela
 * de auth). `skinNum=0` é sempre a skin padrão (a única garantida de
 * existir pra todo campeão). */
export function getChampionSplashUrl(championName: string, skinNum = 0): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${championName}_${skinNum}.jpg`;
}

const TIER_FILE: Record<string, string> = {
  IRON: "iron",
  BRONZE: "bronze",
  SILVER: "silver",
  GOLD: "gold",
  PLATINUM: "platinum",
  EMERALD: "emerald",
  DIAMOND: "diamond",
  MASTER: "master",
  GRANDMASTER: "grandmaster",
  CHALLENGER: "challenger",
};

/** Emblema oficial do elo (Community Dragon, formato .svg — existe pros
 * 10 tiers, nítido em qualquer tamanho). Tier desconhecido/ausente cai
 * pro emblema "unranked". */
export function getRankEmblemUrl(tier: string | null | undefined): string {
  const file = (tier && TIER_FILE[tier]) || "unranked";
  return `${RANKED_EMBLEM_BASE}/${file}.svg`;
}

/** Cada bracket da Trilha de Elo agrupa 2-3 tiers reais (ver
 * lib/businessRules.ts::BRACKETS) — pra mostrar UM emblema por nó da
 * escada, usamos o tier mais alto do grupo (o "alvo" daquele bracket). */
const BRACKET_REPRESENTATIVE_TIER = ["BRONZE", "SILVER", "PLATINUM", "DIAMOND", "CHALLENGER"];

export function getBracketEmblemUrl(bracketId: number): string {
  return getRankEmblemUrl(BRACKET_REPRESENTATIVE_TIER[bracketId] ?? null);
}
