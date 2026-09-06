/**
 * Tipos compartilhados do domínio do LoL Coach.
 *
 * Ficam num arquivo só, sem lógica, para que qualquer peça do projeto
 * (lib de negócio, API routes, componentes React) fale a mesma língua sem
 * duplicar definições — se um campo mudar, muda num lugar só.
 */

export type Role = "TOP" | "JUNGLE" | "MIDDLE" | "BOTTOM" | "UTILITY";

export type Plan = "free" | "paid";

export interface NormalizedMatch {
  matchId: string;
  date: string; // ISO 8601
  durationSec: number;
  win: boolean;
  champion: string;
  role: Role;
  csMin: number;
  vision: number;
  kda: number;
  killPart: number; // 0-1
  deaths: number;
  kills: number;
  assists: number;
  /** Segundo exato em que o jogador morreu no primeiro minuto de jogo,
   * ou null se não morreu cedo. undefined quando essa partida não teve a
   * timeline buscada (só calculamos pras partidas mais recentes, ver
   * lib/analyzeService.ts::EARLY_DEATH_SAMPLE_SIZE — cada cálculo custa
   * uma chamada extra à Riot). */
  earlyDeathSec?: number | null;
}

export interface RankInfo {
  tier: string; // IRON, BRONZE, SILVER, GOLD, PLATINUM, EMERALD, DIAMOND, MASTER, GRANDMASTER, CHALLENGER
  division: string; // I, II, III, IV (vazio para MASTER+)
  lp: number;
  wins: number;
  losses: number;
}

export interface AccountInfo {
  gameName: string;
  tagLine: string;
  level: number;
  /** PUUID da Riot — usado para cachear a identidade no perfil (onboarding),
   * evitando re-resolver o Riot ID em toda análise futura. */
  puuid: string;
  /** Ícone de invocador escolhido pelo jogador — usado no avatar do
   * dashboard em vez das iniciais do nome (ver lib/riotAssets.ts). */
  profileIconId: number;
}

export interface AggregatedMetrics {
  csMin: number;
  vision: number;
  kda: number;
  killPart: number;
  deaths: number;
  winrate: number;
}

export type MetricKey = "csMin" | "vision" | "kda" | "killPart";

export interface MetricGap {
  metric: MetricKey;
  actual: number;
  target: number;
  gapPct: number; // 0 = na meta ou acima; >0 = % abaixo da meta
}

export interface TrainingPlanItem extends MetricGap {
  causa: string;
}

export interface AnalyzeRequestBody {
  gameName: string;
  tagLine: string;
  platform: string;
  apiKey?: string;
  count?: number;
  rankedOnly?: boolean;
}

export interface AnalyzeResponseBody {
  account: AccountInfo;
  rank: RankInfo | null;
  matches: NormalizedMatch[];
}

/**
 * Tipos do novo modelo de produto (coach pessoal, múltiplas contas por
 * usuário) — ver PROJECT_LOG.md e REFACTOR_PLAN.md para o histórico
 * completo da decisão.
 */

/**
 * Perfil "de topo" do usuário — depois da migration 006, `profiles` não
 * carrega mais dados de uma conta Riot específica (isso virou
 * `RiotAccount`, várias por usuário). Só guarda o ponteiro de qual conta
 * está ativa no seletor e se o onboarding da primeira conta já rolou.
 */
export interface UserProfile {
  userId: string;
  activeRiotAccountId: string | null;
  onboardingCompletedAt: string | null; // ISO 8601, null = nunca completou o onboarding de nenhuma conta
}

/**
 * Uma conta de LoL vinculada ao usuário — ver PROJECT_LOG.md
 * ("MULTIPLAS CONTAS DE LOL POR USUARIO") para o histórico da decisão.
 * Cada conta tem seu próprio perfil de coaching (rota, objetivo, ritmo),
 * porque não faz sentido compartilhar isso entre contas diferentes (ex.:
 * uma main Top mirando Diamante e uma secundária Suporte mirando Ouro).
 */
export interface RiotAccount {
  id: string;
  userId: string;
  apelido: string | null;
  riotGameName: string;
  riotTagLine: string;
  riotRegion: string;
  riotPuuid: string;
  mainRole: Role | null;
  eloObjetivo: string | null;
  tempoDisponivelMinSemana: number | null;
  ritmoSugeridoMinSemana: number | null;
  onboardingCompletedAt: string | null; // null = essa conta ainda não respondeu rota/objetivo/tempo
  createdAt: string;
}

export interface OnboardingRiotIdInput {
  gameName: string;
  tagLine: string;
  platform: string;
}

/** Dados usados na sequência de "flashes" do onboarding (ver
 * REFACTOR_PLAN.md seção 3) — elo, rotas e campeões mais jogados, e um
 * insight calculado comparando o usuário ao próximo elo. */
export interface OnboardingFlashData {
  eloLabel: string;
  /** Tier cru (ex.: "GOLD"), null se o jogador não tem elo em Solo/Duo —
   * usado pra montar a URL do emblema oficial (ver lib/riotAssets.ts),
   * separado de eloLabel porque esse já vem formatado ("Ouro II"). */
  tier: string | null;
  topRoles: { role: Role; count: number }[];
  topChampions: { champion: string; count: number }[];
  insight: string;
}

export interface OnboardingRiotIdResponseBody {
  accountId: string;
  account: AccountInfo;
  rank: RankInfo | null;
  flash: OnboardingFlashData;
}

export interface OnboardingCompleteInput {
  accountId: string;
  mainRole: Role;
  eloObjetivo: string;
  tempoDisponivelMinSemana: number;
}

/**
 * Métricas agregadas de jogadores de elite por rota — estrutura da coluna
 * `metricas_medias` (jsonb) de `public.role_benchmarks`. O FORMATO já
 * antecipa a segmentação por fase de jogo definida no REFACTOR_PLAN.md
 * (seção 5), mesmo a coleta de dados em si sendo trabalho de uma fase
 * seguinte (ainda não implementada).
 */
export interface PhaseMetrics {
  csMin: number;
  vision: number;
  kda: number;
  killPart: number;
  deaths: number;
}

export interface RoleBenchmarkMetrics {
  fase0a10: PhaseMetrics;
  fase10a20: PhaseMetrics;
  fase20mais: PhaseMetrics;
}
