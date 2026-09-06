import { computeMatchMetrics, computeEarlyDeathSec, resolveRegional, getSummonerByPuuid, getLeagueEntriesByPuuid, REGIONS } from "../lib/riotApi";

function makeRawMatch(overrides: any = {}) {
  const puuid = "puuid-1";
  const base = {
    metadata: { matchId: "BR1_999" },
    info: {
      gameDuration: 1500, // 25 minutos
      gameEndTimestamp: 1735689600000,
      participants: [
        {
          puuid,
          teamId: 100,
          win: true,
          kills: 6,
          deaths: 4,
          assists: 8,
          totalMinionsKilled: 140,
          neutralMinionsKilled: 20,
          visionScore: 30,
          championName: "Ahri",
          teamPosition: "MIDDLE",
          individualPosition: "MIDDLE",
          challenges: { killParticipation: 0.6 },
        },
        { puuid: "other-1", teamId: 100, kills: 4, deaths: 2, assists: 3 },
        { puuid: "other-2", teamId: 200, kills: 3, deaths: 3, assists: 2 },
      ],
    },
  };
  return { ...base, ...overrides, info: { ...base.info, ...(overrides.info ?? {}) } };
}

describe("REGIONS / resolveRegional", () => {
  it("br1 pertence ao cluster regional americas", () => {
    expect(resolveRegional("br1")).toBe("americas");
  });

  it("kr pertence ao cluster regional asia", () => {
    expect(resolveRegional("kr")).toBe("asia");
  });

  it("toda plataforma listada tem um cluster regional válido", () => {
    const validClusters = ["americas", "asia", "europe", "sea"];
    REGIONS.forEach((r) => expect(validClusters).toContain(r.regional));
  });
});

describe("getSummonerByPuuid / getLeagueEntriesByPuuid — validação de plataforma (segurança)", () => {
  it("getSummonerByPuuid rejeita plataforma desconhecida ANTES de tentar qualquer rede", async () => {
    await expect(getSummonerByPuuid("host-malicioso.com", "puuid-qualquer", "chave-qualquer")).rejects.toThrow();
  });

  it("getLeagueEntriesByPuuid rejeita plataforma desconhecida ANTES de tentar qualquer rede", async () => {
    await expect(getLeagueEntriesByPuuid("host-malicioso.com", "puuid-qualquer", "chave-qualquer")).rejects.toThrow();
  });

  it("string vazia também é rejeitada", async () => {
    await expect(getSummonerByPuuid("", "puuid", "chave")).rejects.toThrow();
  });
});

describe("computeMatchMetrics", () => {
  it("calcula CS/min a partir de minions + monstros neutros / duração", () => {
    const match = makeRawMatch();
    const result = computeMatchMetrics(match, "puuid-1");
    // (140 + 20) / (1500/60) = 160 / 25 = 6.4
    expect(result?.csMin).toBeCloseTo(6.4);
  });

  it("calcula KDA como (kills+assists)/deaths", () => {
    const match = makeRawMatch();
    const result = computeMatchMetrics(match, "puuid-1");
    expect(result?.kda).toBeCloseTo((6 + 8) / 4);
  });

  it("usa challenges.killParticipation quando disponível", () => {
    const match = makeRawMatch();
    const result = computeMatchMetrics(match, "puuid-1");
    expect(result?.killPart).toBeCloseTo(0.6);
  });

  it("calcula killParticipation manualmente quando challenges não vem", () => {
    const match = makeRawMatch();
    delete (match.info.participants[0] as any).challenges;
    const result = computeMatchMetrics(match, "puuid-1");
    // kills do time 100: 6 (puuid-1) + 4 (other-1) = 10
    // (kills+assists do jogador) / kills do time = (6+8)/10 = 1.4 -> mas cravamos como razão simples
    expect(result?.killPart).toBeCloseTo((6 + 8) / 10);
  });

  it("retorna null se o puuid não está entre os participantes", () => {
    const match = makeRawMatch();
    const result = computeMatchMetrics(match, "puuid-inexistente");
    expect(result).toBe(null);
  });

  it("usa MIDDLE como fallback quando a rota vem vazia/desconhecida", () => {
    const match = makeRawMatch({
      info: {
        participants: [
          { ...makeRawMatch().info.participants[0], teamPosition: "", individualPosition: "" },
          ...makeRawMatch().info.participants.slice(1),
        ],
      },
    });
    const result = computeMatchMetrics(match, "puuid-1");
    expect(result?.role).toBe("MIDDLE");
  });

  it("nunca divide por zero quando a duração da partida é zero", () => {
    const match = makeRawMatch({ info: { gameDuration: 0 } });
    const result = computeMatchMetrics(match, "puuid-1");
    expect(Number.isFinite(result?.csMin)).toBeTruthy();
  });
});

describe("computeEarlyDeathSec — métrica de morte no primeiro minuto", () => {
  const match = { metadata: { participants: ["puuid-A", "puuid-B", "puuid-C"] } }; // A=1, B=2, C=3

  it("detecta morte dentro da janela de 60s e devolve o segundo exato", () => {
    const timeline = { info: { frames: [{ events: [{ type: "CHAMPION_KILL", timestamp: 45000, victimId: 2 }] }] } };
    expect(computeEarlyDeathSec(match, timeline, "puuid-B")).toBe(45);
  });

  it("NÃO conta morte depois de 60s", () => {
    const timeline = { info: { frames: [{ events: [{ type: "CHAMPION_KILL", timestamp: 90000, victimId: 2 }] }] } };
    expect(computeEarlyDeathSec(match, timeline, "puuid-B")).toBe(null);
  });

  it("devolve null quando o jogador não morreu", () => {
    const timeline = { info: { frames: [{ events: [] }] } };
    expect(computeEarlyDeathSec(match, timeline, "puuid-B")).toBe(null);
  });

  it("devolve null (não quebra) quando o puuid não está entre os participantes", () => {
    const timeline = { info: { frames: [{ events: [{ type: "CHAMPION_KILL", timestamp: 10000, victimId: 2 }] }] } };
    expect(computeEarlyDeathSec(match, timeline, "puuid-INEXISTENTE")).toBe(null);
  });

  it("pega a morte MAIS CEDO quando há mais de um evento (não a primeira encontrada na iteração)", () => {
    const timeline = {
      info: {
        frames: [
          { events: [{ type: "CHAMPION_KILL", timestamp: 50000, victimId: 2 }] },
          { events: [{ type: "CHAMPION_KILL", timestamp: 20000, victimId: 2 }] },
        ],
      },
    };
    expect(computeEarlyDeathSec(match, timeline, "puuid-B")).toBe(20);
  });

  it("DEFENSIVO: não quebra com timeline vazia, malformada ou null", () => {
    expect(computeEarlyDeathSec(match, {}, "puuid-B")).toBe(null);
    expect(computeEarlyDeathSec(match, null, "puuid-B")).toBe(null);
    expect(computeEarlyDeathSec(match, { info: {} }, "puuid-B")).toBe(null);
  });

  it("ignora eventos de outros tipos (só CHAMPION_KILL importa)", () => {
    const timeline = { info: { frames: [{ events: [{ type: "WARD_PLACED", timestamp: 10000, victimId: 2 }] }] } };
    expect(computeEarlyDeathSec(match, timeline, "puuid-B")).toBe(null);
  });
});
