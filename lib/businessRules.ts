/**
 * Regras de negócio da Trilha de Elo — o núcleo do produto (seção 1.2 do
 * documento de planejamento). Ported do mini-simulador HTML (já validado
 * manualmente ali) para TypeScript testado de verdade aqui.
 *
 * Ponto crítico de design (não repetir o bug já corrigido uma vez no
 * protótipo): as lacunas são sempre calculadas contra o benchmark do
 * PRÓXIMO elo, nunca do elo atual — é isso que gera a rota de treino.
 */
import type { AggregatedMetrics, MetricGap, MetricKey, NormalizedMatch, Role, TrainingPlanItem } from "./types";

export interface Benchmark {
  id: number;
  label: string;
  tiers: string[];
  csMin: number;
  vision: number;
  kda: number;
  killPart: number;
  maxDeaths: number;
  /** true quando os números vieram de role_benchmarks (medido de verdade
   * via scripts/collect-elite-benchmarks.js), não da estimativa fixa
   * abaixo. Ver mergeRealBenchmark(). */
  isReal?: boolean;
  /** Quantas partidas reais sustentam esse número, só quando isReal=true. */
  amostras?: number;
}

// Faixas confirmadas na pesquisa de mercado (CS/min, visão, KDA — seção 10
// do documento). Participação em abates é uma estimativa sinalizada, já
// que a pesquisa original não trouxe um número exato para essa métrica.
export const BRACKETS: Benchmark[] = [
  { id: 0, label: "Ferro / Bronze", tiers: ["IRON", "BRONZE"], csMin: 4.5, vision: 20, kda: 1.3, killPart: 0.45, maxDeaths: 7.5 },
  { id: 1, label: "Prata", tiers: ["SILVER"], csMin: 6.0, vision: 30, kda: 1.6, killPart: 0.5, maxDeaths: 6.5 },
  { id: 2, label: "Ouro / Platina", tiers: ["GOLD", "PLATINUM"], csMin: 7.0, vision: 42, kda: 2.2, killPart: 0.55, maxDeaths: 6.0 },
  { id: 3, label: "Esmeralda / Diamante", tiers: ["EMERALD", "DIAMOND"], csMin: 8.0, vision: 57, kda: 2.6, killPart: 0.58, maxDeaths: 5.5 },
  { id: 4, label: "Mestre+", tiers: ["MASTER", "GRANDMASTER", "CHALLENGER"], csMin: 8.5, vision: 70, kda: 3.5, killPart: 0.6, maxDeaths: 5.0 },
];

/** Índice do bracket mais alto (Mestre+). */
export const TOP_BRACKET_ID = BRACKETS.length - 1;

/**
 * Quais valores de `elo_referencia` (coluna de `role_benchmarks`) cada
 * bracket aceita, em ordem de preferência — usado por
 * lib/roleBenchmarkRepository.ts::getEliteBenchmark().
 *
 * O bracket 4 (Mestre+) usa nomes "antigos" (`CHALLENGER_GM_MASTER` /
 * `DIAMOND_I_EMERALD_I`) DE PROPÓSITO — foi o primeiro bracket coletado
 * (ver PROJECT_LOG.md, "COLETA DE DADOS DE ELITE"), e trocar o nome agora
 * "perderia" o dado já acumulado em produção (a acumulação é por média
 * ponderada, ver scripts/collect-elite-benchmarks.js — trocar a chave
 * zeraria a contagem). Os outros 4 brackets são novos, sem esse
 * problema, então usam nomes diretos batendo com o label do bracket.
 */
export const BRACKET_ELO_REFERENCIA: Record<number, string[]> = {
  0: ["FERRO_BRONZE"],
  1: ["PRATA"],
  2: ["OURO_PLATINA"],
  3: ["ESMERALDA_DIAMANTE"],
  4: ["CHALLENGER_GM_MASTER", "DIAMOND_I_EMERALD_I"],
};

const TIER_TO_BRACKET: Record<string, number> = {};
BRACKETS.forEach((b) => b.tiers.forEach((t) => (TIER_TO_BRACKET[t] = b.id)));

export function getBenchmark(tier: string): Benchmark {
  const id = TIER_TO_BRACKET[tier] ?? 0;
  return BRACKETS[id];
}

export function getNextBenchmark(tier: string): Benchmark {
  const id = TIER_TO_BRACKET[tier] ?? 0;
  return BRACKETS[Math.min(id + 1, BRACKETS.length - 1)];
}

export interface EliteBenchmarkData {
  csMin: number;
  vision: number;
  kda: number;
  killPart: number;
  deaths: number;
  amostras: number;
}

/**
 * Funde um benchmark estimado com dado real medido (role_benchmarks),
 * SE FOR APLICÁVEL. Desde 25/08/2026, aplica em QUALQUER bracket (antes só
 * aplicava no bracket do topo, porque só tínhamos dado real medido lá) —
 * quem decide se há dado disponível pra um bracket específico é
 * lib/roleBenchmarkRepository.ts::getEliteBenchmark(role, bracketId); esta
 * função é pura (sem I/O), só decide COMO aplicar o dado, não busca nada.
 *
 * IMPORTANTE: `maxDeaths` NUNCA é substituído por dado real, mesmo
 * quando disponível. É um limiar de coaching ("não morra mais que isso"),
 * não uma meta a bater — jogadores de elite muitas vezes têm MAIS mortes
 * em média que o teto de elos baixos (partidas mais longas/disputadas),
 * então usar a média deles como "limite máximo" desativaria esse alerta
 * pra quem mais precisa dele.
 */
export function mergeRealBenchmark(benchmark: Benchmark, real: EliteBenchmarkData | null): Benchmark {
  if (!real) return benchmark;
  return {
    ...benchmark,
    csMin: real.csMin,
    vision: real.vision,
    kda: real.kda,
    killPart: real.killPart,
    isReal: true,
    amostras: real.amostras,
  };
}

/**
 * Ordem exata dos 10 elos reais da Riot — usada SÓ pra saber se o
 * jogador alcançou o objetivo LITERAL que ele definiu (não a meta de
 * treino, que continua agrupada por bracket de propósito). Precisa ser
 * uma lista separada de BRACKETS: ali, Ouro e Platina são o mesmo
 * bracket (faz sentido pra meta de treino, os dois têm alvo parecido) —
 * mas usar essa mesma régua pra "o jogador alcançou Platina?" é ERRADO:
 * um jogador em Ouro contaria como "já alcançou Platina", porque estão
 * no mesmo bracket. Foi exatamente esse bug que aconteceu (usuário em
 * Ouro 3 foi parabenizado por "alcançar Platina") — corrigido usando
 * esta lista, não TIER_TO_BRACKET.
 */
const TIER_ORDER = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"];

/**
 * Verifica se o jogador já alcançou (ou passou) o objetivo de elo EXATO
 * que ele mesmo definiu no onboarding — usado pra disparar a
 * parabenização automática (ver PROJECT_LOG.md, "PARABENIZAÇÃO
 * AUTOMÁTICA AO ALCANÇAR A META"). Compara o TIER exato (Ouro só conta
 * como "alcançado Ouro", nunca "alcançado Platina") — ver TIER_ORDER
 * acima pro porquê de não usar bracket aqui.
 */
export function isGoalAchieved(currentTier: string, eloObjetivo: string): boolean {
  const currentIdx = TIER_ORDER.indexOf(currentTier);
  const objetivoIdx = TIER_ORDER.indexOf(eloObjetivo);
  if (currentIdx === -1 || objetivoIdx === -1) return false;
  return currentIdx >= objetivoIdx;
}

/**
 * Calcula o PRÓXIMO objetivo automático depois que o atual foi alcançado
 * — o PRÓXIMO TIER exato na lista (não o topo do próximo bracket — pelo
 * mesmo motivo do isGoalAchieved acima: um salto de bracket pularia
 * tiers inteiros sem o jogador ter passado por eles de verdade). Se o
 * jogador já alcançou Challenger (o topo), o objetivo continua
 * Challenger — não tem pra onde subir mais na nossa régua hoje.
 */
export function nextGoalTier(currentEloObjetivo: string): string {
  const idx = TIER_ORDER.indexOf(currentEloObjetivo);
  if (idx === -1) return currentEloObjetivo;
  return TIER_ORDER[Math.min(idx + 1, TIER_ORDER.length - 1)];
}

interface RoleAdjust {
  csMin: number;
  vision: number;
  killPart: number;
  /** Multiplicador (não soma) porque KDA varia muito entre elos em escala,
   * não em valor absoluto — um ajuste fixo distorceria demais nos
   * extremos (Ferro vs. Mestre+). */
  kdaMultiplier: number;
}

/**
 * Ajustes por rota — cada valor reflete como aquela rota realmente se
 * comporta no jogo, não um "café com leite" aplicado igual pra todo
 * mundo. Estimativas baseadas em conhecimento geral do jogo (mesmo
 * espírito do killPart original, que já era rotulado como estimativa
 * sinalizada) — não são números de um dataset formal. Se no futuro
 * tivermos dados reais agregados por rota (via role_benchmarks, ver
 * REFACTOR_PLAN.md), estes valores devem ser substituídos por medições
 * de verdade em vez de estimativa.
 *
 * TOP: rota isolada (ver lib/knowledge/roles/top.json) — farm um pouco
 *   abaixo da média, visão baixa (fica longe de river/objetivos boa parte
 *   do jogo), a menor participação em abates de todas as rotas, e KDA
 *   tende a ser mais baixo (mais duelos 1x1 sem suporte de time).
 * JUNGLE: farma menos que rota (tempo dividido com ganks/objetivos), mas
 *   tira a maior visão ao lado do suporte (wards de objetivo) e a maior
 *   participação em abates (está envolvido na maioria das lutas do time).
 *   KDA tende a ser mais alto que a média (muitas assistências).
 * MIDDLE: usado como referência neutra (0 em tudo) — os outros ajustes
 *   são relativos a ela.
 * BOTTOM (ADC): geralmente tem o MAIOR farm de todas as rotas (recebe a
 *   wave inteira, precisa escalar em itens), visão baixa (delega ao
 *   suporte) e participação em abates ligeiramente acima da média (é o
 *   dano principal em boa parte das lutas).
 * UTILITY (Suporte): CS não é métrica de coaching pra essa rota (ver
 *   metricsForRole abaixo). Visão é de longe a mais alta de todas as
 *   rotas, participação em abates também é das mais altas (fica perto da
 *   ação o jogo inteiro), e KDA tende a ser o mais alto do jogo (muitas
 *   assistências, relativamente poucas mortes).
 */
const ROLE_ADJUST: Record<Role, RoleAdjust> = {
  TOP: { csMin: -0.3, vision: -3, killPart: -0.08, kdaMultiplier: 0.85 },
  JUNGLE: { csMin: -1.5, vision: 5, killPart: 0.08, kdaMultiplier: 1.1 },
  MIDDLE: { csMin: 0, vision: 0, killPart: 0, kdaMultiplier: 1.0 },
  BOTTOM: { csMin: 0.3, vision: -5, killPart: 0.02, kdaMultiplier: 1.05 },
  UTILITY: { csMin: -9999, vision: 15, killPart: 0.1, kdaMultiplier: 1.3 },
};
const SUPPORT_CS_TARGET = 1.5;

export function adjustedTarget(benchmark: Benchmark, role: Role, metric: MetricKey): number {
  // Dado REAL (role_benchmarks) já é medido separadamente por rota — o
  // ROLE_ADJUST abaixo existe só pra "esticar" a estimativa genérica
  // BRACKETS por rota, e aplicar ele em cima de um número que já é
  // específico da rota contaria o ajuste duas vezes.
  if (benchmark.isReal) {
    switch (metric) {
      case "csMin":
        return role === "UTILITY" ? SUPPORT_CS_TARGET : Math.max(1, benchmark.csMin);
      case "vision":
        return Math.max(5, benchmark.vision);
      case "killPart":
        return Math.min(0.9, Math.max(0.2, benchmark.killPart));
      case "kda":
        return Math.max(0.5, benchmark.kda);
    }
  }

  const adj = ROLE_ADJUST[role] ?? ROLE_ADJUST.MIDDLE;
  switch (metric) {
    case "csMin":
      return role === "UTILITY" ? SUPPORT_CS_TARGET : Math.max(1, benchmark.csMin + adj.csMin);
    case "vision":
      return Math.max(5, benchmark.vision + adj.vision);
    case "killPart":
      return Math.min(0.9, Math.max(0.2, benchmark.killPart + adj.killPart));
    case "kda":
      return Math.max(0.5, benchmark.kda * adj.kdaMultiplier);
  }
}

export function aggregate(matches: NormalizedMatch[]): AggregatedMetrics {
  const n = matches.length || 1;
  const sum = (f: (m: NormalizedMatch) => number) => matches.reduce((s, m) => s + f(m), 0);
  return {
    csMin: sum((m) => m.csMin) / n,
    vision: sum((m) => m.vision) / n,
    kda: sum((m) => m.kda) / n,
    killPart: sum((m) => m.killPart) / n,
    deaths: sum((m) => m.deaths) / n,
    winrate: sum((m) => (m.win ? 1 : 0)) / n,
  };
}

const METRICS: MetricKey[] = ["csMin", "vision", "kda", "killPart"];

/**
 * Quais métricas fazem sentido como ALVO DE TREINO para cada rota.
 *
 * Bug encontrado (23/08/2026): mesmo com SUPPORT_CS_TARGET reduzindo a
 * meta de CS do suporte para 1.5/min, o cálculo de gap é PERCENTUAL sobre
 * a meta — e uma meta pequena amplifica qualquer diferença absoluta
 * pequena em uma porcentagem enorme. Exemplo real: suporte com 0.8 CS/min
 * (normal) vs meta de 1.5 gera 46.7% de gap, ultrapassando o limiar de 8%
 * que pinta o indicador de vermelho e podendo virar a meta #1 do plano de
 * treino — ou seja, o app recomendando "treine CS" para um suporte, o que
 * não é um conselho de coaching correto. A causa raiz é estrutural (gap
 * percentual quebra quando o alvo é próximo de zero), não um ajuste fino
 * de número — por isso CS simplesmente não é uma métrica de treino válida
 * para suporte, e sai da lista de gaps antes mesmo do cálculo acontecer.
 */
export function metricsForRole(role: Role): MetricKey[] {
  if (role === "UTILITY") return ["vision", "kda", "killPart"];
  return METRICS;
}

export function buildGaps(agg: AggregatedMetrics, target: Benchmark, role: Role): MetricGap[] {
  return metricsForRole(role).map((metric) => {
    const targetValue = adjustedTarget(target, role, metric);
    const actual = agg[metric];
    const gapPct = Math.max(0, (targetValue - actual) / targetValue);
    return { metric, actual, target: targetValue, gapPct };
  });
}

function causaRaiz(metric: MetricKey, agg: AggregatedMetrics, benchmark: Benchmark, role: Role): string {
  if (metric === "csMin") {
    if (agg.deaths > benchmark.maxDeaths) {
      return "Suas mortes por partida estão acima do ideal — isso costuma cortar rotas de farm inteiras. Foque primeiro em jogar mais seguro no início da partida antes de forçar o CS/min.";
    }
    if (role === "BOTTOM") {
      return "Atirador é a rota que mais depende de farm alto pra escalar — como você recebe a wave inteira (o suporte não disputa CS), a meta aqui é a mais alta de todas as rotas.";
    }
    if (role === "JUNGLE") {
      return "Farm de jungle sempre fica um pouco abaixo do de rota — o tempo dividido com ganks e objetivos é esperado. Ainda assim, otimizar a rota de camps ajuda a fechar essa lacuna.";
    }
    return "Pratique last-hit em partidas normalizadas e recall no tempo certo para não perder ondas de minion.";
  }
  if (metric === "vision") {
    if (role === "TOP") return "Rota isolada tende a gerar menos visão fora da própria lane — ainda assim, uma sentinela de controle no tri-bush ou no rio já ajuda bastante contra ganks.";
    if (role === "BOTTOM") return "Como atirador é normal ficar um pouco abaixo da meta de visão — ainda assim, compre 1 sentinela de controle extra a cada recall.";
    if (role === "UTILITY") return "Visão é a métrica central do suporte. Priorize colocar sentinelas em objetivos antes de dragão/arauto/barão.";
    return "Compre ao menos uma sentinela de controle por recall e destrua wards inimigas em rotações.";
  }
  if (metric === "kda") {
    if (agg.deaths > benchmark.maxDeaths && agg.killPart < benchmark.killPart) {
      return "Você está morrendo sem participar das trocas do time — reveja seu posicionamento em lutas e evite entrar sozinho(a).";
    }
    if (role === "UTILITY" || role === "JUNGLE") {
      return "Sua rota tende a acumular KDA alto via assistências — um KDA abaixo da meta geralmente indica mortes evitáveis ao se aproximar demais da luta, não falta de abates.";
    }
    return "Evite lutas isoladas sem vantagem clara; deixe a assistência do time aumentar o KDA antes de forçar abates.";
  }
  // killPart
  if (role === "TOP") return "Rota isolada tende a reduzir participação em abates. Depois do primeiro reset, tente rotacionar para o mid ou para objetivos.";
  if (role === "JUNGLE" || role === "UTILITY") {
    return "Sua rota deveria estar entre as maiores participações em abates do time. Se está abaixo da meta, procure se agrupar mais cedo para lutas e objetivos em vez de farmar sozinho(a).";
  }
  return "Tente se agrupar com o time perto de dragão/arauto e evitar ficar de fora das lutas decisivas.";
}

export function buildTrainingPlan(
  gaps: MetricGap[],
  agg: AggregatedMetrics,
  target: Benchmark,
  role: Role,
  maxItems: number = 3
): TrainingPlanItem[] {
  return gaps
    .filter((g) => g.gapPct > 0.05)
    .sort((a, b) => b.gapPct - a.gapPct)
    .slice(0, Math.max(0, maxItems))
    .map((g) => ({ ...g, causa: causaRaiz(g.metric, agg, target, role) }));
}

export interface DiagnosticChip {
  metric: MetricKey;
  kind: "gap" | "ok";
}

export function diagnoseChips(gaps: MetricGap[]): DiagnosticChip[] {
  return gaps.map((g) => ({ metric: g.metric, kind: g.gapPct > 0.08 ? "gap" : "ok" }));
}

export function mostFrequentRole(matches: NormalizedMatch[]): Role {
  const count: Partial<Record<Role, number>> = {};
  matches.forEach((m) => (count[m.role] = (count[m.role] ?? 0) + 1));
  const roles = Object.keys(count) as Role[];
  roles.sort((a, b) => (count[b] ?? 0) - (count[a] ?? 0));
  return roles[0] ?? "MIDDLE";
}

/**
 * Simulação de sonho: estimativa ilustrativa (não uma garantia) de quantas
 * semanas seriam necessárias para fechar 85% da lacuna atual, dado quantas
 * partidas focadas por semana o jogador pretende jogar. Mais partidas por
 * semana aumenta a taxa de melhoria semanal assumida, até um teto.
 */
export function weeksToCloseGap(gapPct: number, matchesPerWeek: number): number {
  if (gapPct <= 0) return 0;
  const rate = Math.min(0.3, 0.04 * matchesPerWeek);
  if (rate <= 0) return Infinity;
  return Math.ceil(Math.log(0.15) / Math.log(1 - rate));
}

// ----------------------------------------------------------------------------
// Detecção de sequência de derrotas / possível tilt
// ----------------------------------------------------------------------------

/** A partir de quantas derrotas SEGUIDAS mostra o alerta na tela. Poderia
 * ser 2 (é o que a orientação de coaching recomenda como limite pra
 * parar de jogar — ver lib/knowledge/macro.json), mas 2 derrotas seguidas
 * acontecem com bastante frequência só por variância normal (~25% de
 * chance em qualquer par de partidas pra quem tem 50% de winrate) — um
 * alerta a cada 2 derrotas viraria ruído que o usuário aprende a
 * ignorar. 3 seguidas já é bem menos provável ser só coincidência
 * (~12,5%), sinal mais forte de que vale a pena avisar. */
export const TILT_ALERT_THRESHOLD = 3;

export interface TiltSignal {
  /** true quando a sequência atual já passou do limiar de alerta. */
  active: boolean;
  /** Quantas derrotas seguidas há agora, contando a partir da partida
   * mais recente pra trás (0 se a última partida foi vitória). */
  streak: number;
}

/**
 * Detecta se o jogador está numa sequência de derrotas ativa AGORA —
 * conta a partir da partida mais recente (assume `matches` ordenado da
 * mais antiga pra mais nova, mesmo formato usado no resto do app; ver
 * lib/analyzeService.ts e lib/matchRepository.ts) e para no primeiro
 * "win" encontrado indo de trás pra frente.
 */
export function detectLosingStreak(matches: NormalizedMatch[]): TiltSignal {
  let streak = 0;
  for (let i = matches.length - 1; i >= 0; i--) {
    if (matches[i].win) break;
    streak++;
  }
  return { active: streak >= TILT_ALERT_THRESHOLD, streak };
}
