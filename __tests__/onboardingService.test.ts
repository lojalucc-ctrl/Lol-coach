import { calcularRitmoSaudavel, buildOnboardingFlash } from "../lib/onboardingService";
import type { NormalizedMatch, RankInfo } from "../lib/types";

function match(overrides: Partial<NormalizedMatch> = {}): NormalizedMatch {
  return {
    matchId: "m1",
    date: "2026-08-01T12:00:00.000Z",
    durationSec: 1500,
    win: true,
    champion: "Ahri",
    role: "MIDDLE",
    csMin: 5.0,
    vision: 25,
    kda: 2.0,
    killPart: 0.5,
    deaths: 4,
    kills: 4,
    assists: 4,
    ...overrides,
  };
}

describe("calcularRitmoSaudavel", () => {
  it("nunca devolve o valor literal sem ajuste — aplica o fator de folga", () => {
    expect(calcularRitmoSaudavel(300)).toBe(240); // 300 * 0.8
  });

  it("respeita o piso mínimo mesmo se o usuário informar muito pouco tempo", () => {
    expect(calcularRitmoSaudavel(10)).toBe(60);
  });

  it("respeita o teto saudável mesmo se o usuário informar tempo excessivo", () => {
    expect(calcularRitmoSaudavel(4000)).toBe(600);
  });
});

describe("buildOnboardingFlash", () => {
  it("mostra 'Sem elo' quando o jogador não tem rank em Solo/Duo", () => {
    const flash = buildOnboardingFlash(null, [match()]);
    expect(flash.eloLabel).toBe("Sem elo (Solo/Duo)");
    expect(flash.tier).toBe(null); // sem tier cru também, pra não montar emblema errado
  });

  it("monta o elo label a partir do rank", () => {
    const rank: RankInfo = { tier: "GOLD", division: "II", lp: 40, wins: 10, losses: 8 };
    const flash = buildOnboardingFlash(rank, [match()]);
    expect(flash.eloLabel).toContain("II");
    expect(flash.tier).toBe("GOLD"); // cru, sem formatação — pra montar a URL do emblema
  });

  it("ordena rotas e campeões por frequência, do mais jogado para o menos", () => {
    const matches = [
      match({ role: "MIDDLE", champion: "Ahri" }),
      match({ role: "MIDDLE", champion: "Ahri" }),
      match({ role: "TOP", champion: "Garen" }),
    ];
    const flash = buildOnboardingFlash(null, matches);
    expect(flash.topRoles[0]).toEqual({ role: "MIDDLE", count: 2 });
    expect(flash.topChampions[0]).toEqual({ champion: "Ahri", count: 2 });
  });

  it("gera uma frase de insight quando há partidas", () => {
    const rank: RankInfo = { tier: "SILVER", division: "III", lp: 20, wins: 5, losses: 5 };
    const matches = [match({ csMin: 3.0, role: "MIDDLE" })]; // bem abaixo da média esperada
    const flash = buildOnboardingFlash(rank, matches);
    expect(flash.insight.length).toBeGreaterThan(0);
  });

  it("orienta a jogar partidas ranqueadas quando não há nenhuma partida", () => {
    const flash = buildOnboardingFlash(null, []);
    expect(flash.insight).toContain("partidas ranqueadas");
  });
});
