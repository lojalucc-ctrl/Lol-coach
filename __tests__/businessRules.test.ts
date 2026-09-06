import {
  getBenchmark,
  getNextBenchmark,
  adjustedTarget,
  aggregate,
  buildGaps,
  buildTrainingPlan,
  diagnoseChips,
  mostFrequentRole,
  weeksToCloseGap,
  mergeRealBenchmark,
  TOP_BRACKET_ID,
  BRACKETS,
  BRACKET_ELO_REFERENCIA,
  isGoalAchieved,
  nextGoalTier,
  detectLosingStreak,
  TILT_ALERT_THRESHOLD,
} from "../lib/businessRules";
import type { NormalizedMatch } from "../lib/types";

function makeMatch(overrides: Partial<NormalizedMatch>): NormalizedMatch {
  return {
    matchId: "M1",
    date: "2026-08-01T00:00:00.000Z",
    durationSec: 1600,
    win: true,
    champion: "Ahri",
    role: "MIDDLE",
    csMin: 6,
    vision: 20,
    kda: 2,
    killPart: 0.5,
    deaths: 4,
    kills: 4,
    assists: 4,
    ...overrides,
  };
}

describe("getBenchmark / getNextBenchmark", () => {
  it("agrupa IRON e BRONZE na mesma faixa", () => {
    expect(getBenchmark("IRON").label).toBe(getBenchmark("BRONZE").label);
  });

  it("o próximo elo de SILVER é a faixa Ouro/Platina", () => {
    const next = getNextBenchmark("SILVER");
    expect(next.label).toContain("Ouro");
  });

  it("o próximo elo de MASTER é a própria faixa Mestre+ (não existe acima)", () => {
    const current = getBenchmark("MASTER");
    const next = getNextBenchmark("MASTER");
    expect(next.id).toBe(current.id);
  });
});

describe("adjustedTarget", () => {
  const benchmark = getBenchmark("SILVER"); // usado só como base numérica

  it("suporte tem meta de CS/min bem baixa, independente do elo", () => {
    expect(adjustedTarget(benchmark, "UTILITY", "csMin")).toBeLessThan(2);
  });

  it("topo tem meta de CS/min menor que o meio", () => {
    const top = adjustedTarget(benchmark, "TOP", "csMin");
    const mid = adjustedTarget(benchmark, "MIDDLE", "csMin");
    expect(top).toBeLessThan(mid);
  });

  it("atirador tem a meta de CS/min MAIS ALTA de todas as rotas (recebe a wave inteira)", () => {
    const bottom = adjustedTarget(benchmark, "BOTTOM", "csMin");
    (["TOP", "JUNGLE", "MIDDLE"] as const).forEach((role) => {
      expect(bottom).toBeGreaterThan(adjustedTarget(benchmark, role, "csMin"));
    });
  });

  it("jungle tem meta de visão maior que o meio", () => {
    const jungle = adjustedTarget(benchmark, "JUNGLE", "vision");
    const mid = adjustedTarget(benchmark, "MIDDLE", "vision");
    expect(jungle).toBeGreaterThan(mid);
  });

  it("suporte tem a meta de visão MAIS ALTA de todas as rotas", () => {
    const support = adjustedTarget(benchmark, "UTILITY", "vision");
    (["TOP", "JUNGLE", "MIDDLE", "BOTTOM"] as const).forEach((role) => {
      expect(support).toBeGreaterThan(adjustedTarget(benchmark, role, "vision"));
    });
  });

  it("top tem meta de visão menor que o meio (rota mais isolada, ver top.json)", () => {
    const top = adjustedTarget(benchmark, "TOP", "vision");
    const mid = adjustedTarget(benchmark, "MIDDLE", "vision");
    expect(top).toBeLessThan(mid);
  });

  it("jungle e suporte têm as maiores metas de participação em abates", () => {
    const jungle = adjustedTarget(benchmark, "JUNGLE", "killPart");
    const support = adjustedTarget(benchmark, "UTILITY", "killPart");
    const top = adjustedTarget(benchmark, "TOP", "killPart");
    const mid = adjustedTarget(benchmark, "MIDDLE", "killPart");
    expect(jungle).toBeGreaterThan(mid);
    expect(support).toBeGreaterThan(mid);
    expect(top).toBeLessThan(mid); // top segue sendo a rota mais isolada
  });

  it("KDA agora varia por rota (antes era igual pra todo mundo) — suporte tem a maior meta, top a menor", () => {
    const support = adjustedTarget(benchmark, "UTILITY", "kda");
    const jungle = adjustedTarget(benchmark, "JUNGLE", "kda");
    const mid = adjustedTarget(benchmark, "MIDDLE", "kda");
    const top = adjustedTarget(benchmark, "TOP", "kda");
    expect(support).toBeGreaterThan(mid);
    expect(jungle).toBeGreaterThan(mid);
    expect(top).toBeLessThan(mid);
  });
});

describe("aggregate", () => {
  it("calcula a média simples de cada métrica", () => {
    const matches = [
      makeMatch({ csMin: 4, vision: 10, kda: 1, killPart: 0.4, deaths: 5 }),
      makeMatch({ csMin: 6, vision: 20, kda: 3, killPart: 0.6, deaths: 3 }),
    ];
    const agg = aggregate(matches);
    expect(agg.csMin).toBeCloseTo(5);
    expect(agg.vision).toBeCloseTo(15);
    expect(agg.kda).toBeCloseTo(2);
    expect(agg.killPart).toBeCloseTo(0.5);
  });
});

describe("buildGaps — compara com o PRÓXIMO elo, não o atual", () => {
  it("um jogador Prata mediano tem lacuna real contra o padrão Ouro/Platina", () => {
    const matches = [makeMatch({ csMin: 6.08, vision: 22.5, kda: 2.46, killPart: 0.55 })];
    const agg = aggregate(matches);
    const target = getNextBenchmark("SILVER"); // Ouro/Platina
    const gaps = buildGaps(agg, target, "MIDDLE");

    const visionGap = gaps.find((g) => g.metric === "vision")!;
    const csGap = gaps.find((g) => g.metric === "csMin")!;

    expect(visionGap.gapPct).toBeGreaterThan(0.3); // grande lacuna de visão
    expect(csGap.gapPct).toBeGreaterThan(0.05); // pequena lacuna de farm
  });

  it("gapPct nunca é negativo (métrica acima da meta conta como 0, não como sobra)", () => {
    const agg = { csMin: 20, vision: 100, kda: 10, killPart: 0.9, deaths: 1, winrate: 1 };
    const target = getBenchmark("IRON");
    const gaps = buildGaps(agg, target, "MIDDLE");
    gaps.forEach((g) => expect(g.gapPct).toBeGreaterThanOrEqual(0));
  });

  it("CS/min NÃO aparece nos gaps de suporte — farm não é métrica de coaching pra essa rota", () => {
    // Bug real encontrado (23/08/2026): com meta de CS reduzida para 1.5
    // e CS real típico de suporte (0.8), o gap percentual dava 46.7% —
    // acima do limiar que pinta a métrica de vermelho e pode virar meta
    // #1 do plano de treino, recomendando "treinar farm" pra um suporte.
    const agg = { csMin: 0.8, vision: 45, kda: 2.5, killPart: 0.55, deaths: 5, winrate: 0.5 };
    const target = getBenchmark("GOLD");
    const gaps = buildGaps(agg, target, "UTILITY");

    expect(gaps.find((g) => g.metric === "csMin")).toBeUndefined();
    expect(gaps.map((g) => g.metric).sort()).toEqual(["kda", "killPart", "vision"]);
  });

  it("CS/min continua aparecendo normalmente para as outras 4 rotas", () => {
    const agg = { csMin: 6, vision: 30, kda: 2, killPart: 0.5, deaths: 5, winrate: 0.5 };
    const target = getBenchmark("GOLD");
    (["TOP", "JUNGLE", "MIDDLE", "BOTTOM"] as const).forEach((role) => {
      const gaps = buildGaps(agg, target, role);
      expect(gaps.find((g) => g.metric === "csMin")).toBeDefined();
    });
  });
});

describe("buildTrainingPlan — prioriza lacunas e aplica causa raiz", () => {
  it("NUNCA recomenda 'treinar farm' para um suporte, mesmo com CS bem abaixo da meta antiga", () => {
    const agg = { csMin: 0.5, vision: 20, kda: 1.0, killPart: 0.3, deaths: 8, winrate: 0.3 };
    const target = getBenchmark("SILVER");
    const gaps = buildGaps(agg, target, "UTILITY");
    const plan = buildTrainingPlan(gaps, agg, target, "UTILITY");
    expect(plan.find((item) => item.metric === "csMin")).toBeUndefined();
  });

  it("prioriza no máximo 3 métricas, ordenadas da maior para a menor lacuna", () => {
    const agg = { csMin: 3, vision: 5, kda: 0.5, killPart: 0.2, deaths: 8, winrate: 0.3 };
    const target = getBenchmark("EMERALD");
    const gaps = buildGaps(agg, target, "MIDDLE");
    const plan = buildTrainingPlan(gaps, agg, target, "MIDDLE");
    expect(plan.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < plan.length; i++) {
      expect(plan[i - 1].gapPct).toBeGreaterThanOrEqual(plan[i].gapPct);
    }
  });

  it("respeita um teto de metas menor quando informado (ex.: plano free = 1)", () => {
    const agg = { csMin: 3, vision: 5, kda: 0.5, killPart: 0.2, deaths: 8, winrate: 0.3 };
    const target = getBenchmark("EMERALD");
    const gaps = buildGaps(agg, target, "MIDDLE");
    const planFree = buildTrainingPlan(gaps, agg, target, "MIDDLE", 1);
    const planPaid = buildTrainingPlan(gaps, agg, target, "MIDDLE", 3);
    expect(planFree).toHaveLength(1);
    expect(planPaid.length).toBeGreaterThan(1);
    // o teto menor não muda a prioridade — o item que sobra é sempre o de maior lacuna
    expect(planFree[0].metric).toBe(planPaid[0].metric);
  });

  it("aponta causa raiz de farm baixo quando as mortes estão acima do ideal", () => {
    const agg = { csMin: 3, vision: 40, kda: 2, killPart: 0.5, deaths: 9, winrate: 0.4 };
    const target = getBenchmark("GOLD");
    const gaps = buildGaps(agg, target, "MIDDLE");
    const plan = buildTrainingPlan(gaps, agg, target, "MIDDLE");
    const csItem = plan.find((p) => p.metric === "csMin");
    expect(csItem?.causa).toContain("morte");
  });

  it("quando nenhuma métrica tem lacuna relevante, o plano vem vazio", () => {
    const agg = { csMin: 20, vision: 100, kda: 10, killPart: 0.9, deaths: 1, winrate: 1 };
    const target = getBenchmark("IRON");
    const gaps = buildGaps(agg, target, "MIDDLE");
    const plan = buildTrainingPlan(gaps, agg, target, "MIDDLE");
    expect(plan).toHaveLength(0);
  });
});

describe("diagnoseChips", () => {
  it("classifica cada métrica como lacuna ou em dia", () => {
    const gaps = [
      { metric: "csMin" as const, actual: 3, target: 7, gapPct: 0.57 },
      { metric: "vision" as const, actual: 50, target: 40, gapPct: 0 },
    ];
    const chips = diagnoseChips(gaps);
    expect(chips.find((c) => c.metric === "csMin")?.kind).toBe("gap");
    expect(chips.find((c) => c.metric === "vision")?.kind).toBe("ok");
  });
});

describe("mostFrequentRole", () => {
  it("identifica a rota mais jogada entre as partidas analisadas", () => {
    const matches = [
      makeMatch({ role: "MIDDLE" }),
      makeMatch({ role: "MIDDLE" }),
      makeMatch({ role: "TOP" }),
    ];
    expect(mostFrequentRole(matches)).toBe("MIDDLE");
  });
});

describe("weeksToCloseGap (simulação de sonho)", () => {
  it("mais partidas por semana reduz o número de semanas estimado", () => {
    const weeksFew = weeksToCloseGap(0.4, 1);
    const weeksMany = weeksToCloseGap(0.4, 10);
    expect(weeksMany).toBeLessThan(weeksFew);
  });

  it("lacuna zero retorna zero semanas", () => {
    expect(weeksToCloseGap(0, 5)).toBe(0);
  });
});

describe("mergeRealBenchmark — integração com dados reais de role_benchmarks", () => {
  const realData = { csMin: 6.95, vision: 25.1, kda: 4.47, killPart: 0.5, deaths: 5.4, amostras: 45 };

  it("aplica o dado real no bracket Mestre+ (TOP_BRACKET_ID)", () => {
    const topBracket = BRACKETS[TOP_BRACKET_ID];
    const merged = mergeRealBenchmark(topBracket, realData);
    expect(merged.isReal).toBe(true);
    expect(merged.csMin).toBe(realData.csMin);
    expect(merged.vision).toBe(realData.vision);
    expect(merged.amostras).toBe(45);
  });

  it("DESDE 25/08/2026 também aplica dado real em brackets mais baixos (Prata, Ouro/Platina etc.) quando fornecido", () => {
    const silverBracket = BRACKETS[1];
    const merged = mergeRealBenchmark(silverBracket, realData);
    expect(merged.isReal).toBe(true);
    expect(merged.csMin).toBe(realData.csMin);
  });

  it("devolve o benchmark original sem alteração quando real é null (nenhum bracket tem estimativa alterada à toa)", () => {
    for (const bracket of BRACKETS) {
      const merged = mergeRealBenchmark(bracket, null);
      expect(merged).toEqual(bracket);
    }
  });

  it("NUNCA substitui maxDeaths, mesmo com dado real disponível (é limiar de coaching, não meta a bater)", () => {
    const topBracket = BRACKETS[TOP_BRACKET_ID];
    const merged = mergeRealBenchmark(topBracket, realData);
    expect(merged.maxDeaths).toBe(topBracket.maxDeaths); // não veio de realData.deaths
  });

  it("adjustedTarget usa o valor real DIRETO (sem ROLE_ADJUST por cima) quando isReal=true", () => {
    const topBracket = BRACKETS[TOP_BRACKET_ID];
    const merged = mergeRealBenchmark(topBracket, realData);
    // Sem isReal, JUNGLE teria csMin ajustado (base + delta); com isReal,
    // deve devolver o número medido exatamente, sem ajuste por cima.
    expect(adjustedTarget(merged, "JUNGLE", "csMin")).toBe(realData.csMin);
    expect(adjustedTarget(merged, "JUNGLE", "vision")).toBe(realData.vision);
    expect(adjustedTarget(merged, "JUNGLE", "kda")).toBe(realData.kda);
  });
});

describe("BRACKET_ELO_REFERENCIA — mapeamento pra role_benchmarks.elo_referencia", () => {
  it("cada um dos 5 brackets tem pelo menos uma referência de elo configurada", () => {
    for (const bracket of BRACKETS) {
      expect(BRACKET_ELO_REFERENCIA[bracket.id]?.length).toBeGreaterThan(0);
    }
  });

  it("o bracket do topo mantém os nomes antigos (compatibilidade com dado já coletado em produção)", () => {
    expect(BRACKET_ELO_REFERENCIA[TOP_BRACKET_ID]).toContain("CHALLENGER_GM_MASTER");
    expect(BRACKET_ELO_REFERENCIA[TOP_BRACKET_ID]).toContain("DIAMOND_I_EMERALD_I");
  });
});

describe("isGoalAchieved / nextGoalTier — parabenização automática", () => {
  it("REGRESSÃO DO BUG RELATADO: Ouro NÃO conta como Platina alcançada, mesmo sendo o mesmo bracket de treino", () => {
    // Usuário real ficou em GOLD 3 e foi parabenizado por "alcançar Platina"
    // — porque Ouro e Platina são o mesmo BRACKET de treino (ver
    // lib/businessRules.ts::BRACKETS), mas isso não deveria valer pra
    // saber se o objetivo LITERAL da pessoa foi alcançado.
    expect(isGoalAchieved("GOLD", "PLATINUM")).toBe(false);
  });

  it("considera alcançada quando o tier é exatamente igual ao objetivo", () => {
    expect(isGoalAchieved("PLATINUM", "PLATINUM")).toBe(true);
  });

  it("não considera alcançada quando ainda está abaixo do objetivo", () => {
    expect(isGoalAchieved("SILVER", "GOLD")).toBe(false);
  });

  it("considera alcançada quando já passou muito do objetivo", () => {
    expect(isGoalAchieved("DIAMOND", "GOLD")).toBe(true);
  });

  it("nextGoalTier sobe um tier exato por vez (não pula pro topo do próximo bracket)", () => {
    expect(nextGoalTier("SILVER")).toBe("GOLD"); // Prata -> Ouro (não Platina, pulando Ouro)
    expect(nextGoalTier("GOLD")).toBe("PLATINUM"); // Ouro -> Platina
    expect(nextGoalTier("PLATINUM")).toBe("EMERALD"); // Platina -> Esmeralda
    expect(nextGoalTier("DIAMOND")).toBe("MASTER"); // Diamante -> Mestre
  });

  it("no teto (Mestre+), o próximo objetivo continua sendo o teto — não sobe mais", () => {
    expect(nextGoalTier("CHALLENGER")).toBe("CHALLENGER");
  });
});

describe("detectLosingStreak — alerta de possível tilt", () => {
  it("streak 0 e active=false quando a partida mais recente foi vitória", () => {
    const matches = [makeMatch({ win: false }), makeMatch({ win: false }), makeMatch({ win: true })];
    const signal = detectLosingStreak(matches);
    expect(signal.streak).toBe(0);
    expect(signal.active).toBe(false);
  });

  it("conta a partir da MAIS RECENTE (final do array) pra trás, parando na primeira vitória", () => {
    // ordem: mais antiga -> mais recente (mesmo padrão do resto do app)
    const matches = [
      makeMatch({ win: true }),
      makeMatch({ win: false }), // derrota mais antiga, não deveria contar
      makeMatch({ win: false }),
      makeMatch({ win: false }),
    ];
    const signal = detectLosingStreak(matches);
    expect(signal.streak).toBe(3); // as 3 últimas, não as 4 partidas
  });

  it(`NÃO ativa com ${TILT_ALERT_THRESHOLD - 1} derrotas seguidas (limiar é ${TILT_ALERT_THRESHOLD}, pra não virar ruído)`, () => {
    const matches = Array.from({ length: TILT_ALERT_THRESHOLD - 1 }, () => makeMatch({ win: false }));
    const signal = detectLosingStreak(matches);
    expect(signal.active).toBe(false);
  });

  it(`ativa exatamente ao atingir ${TILT_ALERT_THRESHOLD} derrotas seguidas`, () => {
    const matches = Array.from({ length: TILT_ALERT_THRESHOLD }, () => makeMatch({ win: false }));
    const signal = detectLosingStreak(matches);
    expect(signal.active).toBe(true);
    expect(signal.streak).toBe(TILT_ALERT_THRESHOLD);
  });

  it("continua ativo com uma sequência ainda maior", () => {
    const matches = Array.from({ length: TILT_ALERT_THRESHOLD + 4 }, () => makeMatch({ win: false }));
    const signal = detectLosingStreak(matches);
    expect(signal.active).toBe(true);
    expect(signal.streak).toBe(TILT_ALERT_THRESHOLD + 4);
  });

  it("não quebra com lista vazia (usuário sem partidas ainda)", () => {
    const signal = detectLosingStreak([]);
    expect(signal.streak).toBe(0);
    expect(signal.active).toBe(false);
  });
});
