import { getPlanLimits, clampMatchCount, clampTrainingGoals, canAccessChampionCoaching, historyCutoffDate } from "../lib/planGate";

describe("getPlanLimits", () => {
  it("free tem limite de 5 partidas", () => expect(getPlanLimits("free").maxMatchesToAnalyze).toBe(5));
  it("paid tem limite de 20 partidas", () => expect(getPlanLimits("paid").maxMatchesToAnalyze).toBe(20));
  it("plano desconhecido cai para free (fail-safe)", () => expect(getPlanLimits("bla").maxMatchesToAnalyze).toBe(5));
});

describe("clampMatchCount", () => {
  it("free pedindo 20 é limitado a 5", () => expect(clampMatchCount("free", 20)).toBe(5));
  it("paid pedindo 20 mantém 20", () => expect(clampMatchCount("paid", 20)).toBe(20));
  it("paid pedindo 999 é limitado a 20", () => expect(clampMatchCount("paid", 999)).toBe(20));
  it("pedindo 0 ou negativo vira 1", () => {
    expect(clampMatchCount("free", 0)).toBe(1);
    expect(clampMatchCount("paid", -5)).toBe(1);
  });
});

describe("outras funções de plano", () => {
  it("free não acessa coaching por campeão", () => expect(canAccessChampionCoaching("free")).toBe(false));
  it("paid acessa coaching por campeão", () => expect(canAccessChampionCoaching("paid")).toBe(true));
  it("clampTrainingGoals respeita teto do free (1)", () => expect(clampTrainingGoals("free", 3)).toBe(1));
  it("historyCutoffDate do free é 7 dias atrás", () => {
    const now = new Date("2026-08-17T12:00:00Z");
    const cutoff = historyCutoffDate("free", now);
    expect(cutoff.toISOString().slice(0, 10)).toBe("2026-08-10");
  });
});
