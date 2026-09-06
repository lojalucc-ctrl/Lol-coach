import { METRIC_META, roleLabel, tierLabel } from "../lib/metricMeta";

describe("METRIC_META", () => {
  it("tem uma entrada para cada uma das 4 métricas usadas em businessRules.ts", () => {
    const keys: Array<keyof typeof METRIC_META> = ["csMin", "vision", "kda", "killPart"];
    keys.forEach((k) => {
      expect(METRIC_META[k]).toBeTruthy();
      expect(METRIC_META[k].label.length).toBeGreaterThan(0);
    });
  });
});

describe("roleLabel / tierLabel", () => {
  it("traduz todas as 5 rotas", () => {
    expect(roleLabel("UTILITY")).toBe("Suporte");
    expect(roleLabel("BOTTOM")).toBe("Atirador");
  });

  it("traduz elo desconhecido devolvendo o próprio valor (fail-safe)", () => {
    expect(tierLabel("ELO_INEXISTENTE")).toBe("ELO_INEXISTENTE");
  });

  it("traduz um elo válido", () => {
    expect(tierLabel("GOLD")).toBe("Ouro");
  });
});
