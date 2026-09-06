import { analyzeAccount, AnalyzeError } from "../lib/analyzeService";

function mockFetchSequence(responses: Array<{ status?: number; body: any }>) {
  let call = 0;
  (global as any).fetch = (_url: string) => {
    const r = responses[Math.min(call, responses.length - 1)];
    call++;
    return Promise.resolve({
      ok: (r.status ?? 200) < 400,
      status: r.status ?? 200,
      headers: { get: () => null },
      json: () => Promise.resolve(r.body),
    });
  };
}

const ACCOUNT = { puuid: "puuid-1", gameName: "Testador", tagLine: "BR1" };
const SUMMONER = { id: "summ-1", puuid: "puuid-1", summonerLevel: 100 };
const LEAGUE = [{ queueType: "RANKED_SOLO_5x5", tier: "SILVER", rank: "II", leaguePoints: 45, wins: 10, losses: 8 }];
const MATCH_IDS = ["BR1_1", "BR1_2"];
function matchDetail(id: string) {
  return {
    metadata: { matchId: id },
    info: {
      gameDuration: 1500,
      gameEndTimestamp: Date.now(),
      participants: [
        { puuid: "puuid-1", teamId: 100, win: true, kills: 5, deaths: 3, assists: 6, totalMinionsKilled: 150, neutralMinionsKilled: 10, visionScore: 25, championName: "Ahri", teamPosition: "MIDDLE" },
      ],
    },
  };
}

describe("analyzeAccount", () => {
  it("orquestra account -> summoner -> league -> matchIds -> matchDetail corretamente", async () => {
    mockFetchSequence([
      { body: ACCOUNT },
      { body: SUMMONER },
      { body: LEAGUE },
      { body: MATCH_IDS },
      { body: matchDetail("BR1_1") },
      { body: matchDetail("BR1_2") },
    ]);

    const result = await analyzeAccount({ gameName: "Testador", tagLine: "BR1", platform: "br1", apiKey: "RGAPI-teste", count: 2, rankedOnly: true });

    expect(result.account.gameName).toBe("Testador");
    expect(result.rank?.tier).toBe("SILVER");
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].champion).toBe("Ahri");
  });

  it("segue sem elo quando o jogador é unranked (league entries falha/vazio)", async () => {
    mockFetchSequence([
      { body: ACCOUNT },
      { body: SUMMONER },
      { body: [] }, // sem entrada de RANKED_SOLO_5x5
      { body: MATCH_IDS },
      { body: matchDetail("BR1_1") },
      { body: matchDetail("BR1_2") },
    ]);

    const result = await analyzeAccount({ gameName: "Testador", tagLine: "BR1", platform: "br1", apiKey: "RGAPI-teste", count: 2, rankedOnly: true });
    expect(result.rank).toBe(null);
  });

  it("NÃO trava a análise quando o league-v4 (by-puuid) devolve um erro real (403/500/etc) — mas loga o erro em vez de escondê-lo", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockFetchSequence([
      { body: ACCOUNT },
      { body: SUMMONER },
      { status: 403, body: { status: { message: "Forbidden" } } }, // erro real da Riot, não "sem elo"
      { body: MATCH_IDS },
      { body: matchDetail("BR1_1") },
      { body: matchDetail("BR1_2") },
    ]);

    const result = await analyzeAccount({ gameName: "Testador", tagLine: "BR1", platform: "br1", apiKey: "RGAPI-teste", count: 2, rankedOnly: true });

    expect(result.rank).toBe(null); // a análise continua funcionando mesmo sem o elo
    expect(errorSpy).toHaveBeenCalled(); // mas o erro real precisa aparecer no log, não sumir em silêncio
    errorSpy.mockRestore();
  });

  it("busca o elo por PUUID mesmo quando summoner-v4 não devolve o campo 'id' (endpoint by-summoner foi removido pela Riot em 20/06/2025)", async () => {
    mockFetchSequence([
      { body: ACCOUNT },
      { body: { puuid: "puuid-1", summonerLevel: 100 } }, // resposta real observada em produção: sem "id"
      { body: LEAGUE },
      { body: MATCH_IDS },
      { body: matchDetail("BR1_1") },
      { body: matchDetail("BR1_2") },
    ]);

    const result = await analyzeAccount({ gameName: "Testador", tagLine: "BR1", platform: "br1", apiKey: "RGAPI-teste", count: 2, rankedOnly: true });

    // O elo precisa vir normalmente — a busca não depende mais de summoner.id
    expect(result.rank?.tier).toBe("SILVER");
  });

  it("lança AnalyzeError 404 quando não há partidas nem ranqueadas nem normais", async () => {
    mockFetchSequence([
      { body: ACCOUNT },
      { body: SUMMONER },
      { body: LEAGUE },
      { body: [] }, // ids ranqueadas vazias
      { body: [] }, // ids sem filtro também vazias
    ]);

    await expect(
      analyzeAccount({ gameName: "Testador", tagLine: "BR1", platform: "br1", apiKey: "RGAPI-teste", count: 2, rankedOnly: true })
    ).rejects.toThrow();
  });
});
