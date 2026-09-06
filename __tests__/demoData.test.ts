import { demoAccount, demoRank, demoMatches } from "../lib/demoData";

describe("dados de demonstração", () => {
  it("tem 10 partidas, todas com dados coerentes", () => {
    expect(demoMatches).toHaveLength(10);
    demoMatches.forEach((m) => {
      expect(m.csMin).toBeGreaterThan(0);
      expect(Number.isFinite(m.kda)).toBeTruthy();
      expect(m.killPart).toBeGreaterThan(0);
      expect(m.killPart).toBeLessThanOrEqual(1);
    });
  });

  it("as datas estão em ordem crescente (mais antiga primeiro)", () => {
    for (let i = 1; i < demoMatches.length; i++) {
      expect(new Date(demoMatches[i].date).getTime()).toBeGreaterThan(new Date(demoMatches[i - 1].date).getTime());
    }
  });

  it("o jogador de demonstração é Prata, condizente com a narrativa documentada", () => {
    expect(demoRank.tier).toBe("SILVER");
    expect(demoAccount.gameName).toBe("Exemplo");
  });
});
