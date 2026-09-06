import { saveMatches, getSavedMatches, matchToRow, rowToMatch } from "../lib/matchRepository";
import type { NormalizedMatch } from "../lib/types";

const sampleMatch: NormalizedMatch = {
  matchId: "BR1_123456",
  date: "2026-08-01T12:00:00.000Z",
  durationSec: 1620,
  win: true,
  champion: "Ahri",
  role: "MIDDLE",
  csMin: 7.2,
  vision: 28,
  kda: 3.5,
  killPart: 0.62,
  deaths: 2,
  kills: 5,
  assists: 4,
};

/** Cliente Supabase falso — grava o que foi chamado para os testes conferirem. */
function fakeClient(opts: { upsertResult?: any; selectResult?: any } = {}) {
  const calls: any = {};
  const client: any = {
    from(table: string) {
      calls.table = table;
      return {
        upsert(rows: any, upsertOpts: any) {
          calls.upsertRows = rows;
          calls.upsertOpts = upsertOpts;
          return Promise.resolve(opts.upsertResult ?? { error: null });
        },
        select(cols: string) {
          calls.selectCols = cols;
          return {
            eq(col: string, val: any) {
              calls.eqCol = col;
              calls.eqVal = val;
              return {
                order(col2: string, o: any) {
                  calls.orderCol = col2;
                  calls.orderOpts = o;
                  return {
                    limit(n: number) {
                      calls.limitN = n;
                      return Promise.resolve(opts.selectResult ?? { data: [], error: null });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
  return { client, calls };
}

describe("matchToRow / rowToMatch — round-trip", () => {
  it("converte para linha e de volta sem perder dados", () => {
    const row = matchToRow("user-123", "acc-1", sampleMatch);
    const back = rowToMatch(row);
    expect(back.matchId).toBe(sampleMatch.matchId);
    expect(back.csMin).toBe(sampleMatch.csMin);
    expect(back.kda).toBe(sampleMatch.kda);
    expect(back.win).toBe(sampleMatch.win);
    expect(back.role).toBe(sampleMatch.role);
  });

  it("matchToRow inclui o usuario_id e o riot_account_id passados", () => {
    const row = matchToRow("user-abc", "acc-xyz", sampleMatch);
    expect(row.usuario_id).toBe("user-abc");
    expect(row.riot_account_id).toBe("acc-xyz");
    expect(row.riot_match_id).toBe("BR1_123456");
  });
});

describe("saveMatches", () => {
  it("não chama o cliente quando a lista de partidas está vazia", async () => {
    const { client, calls } = fakeClient();
    const result = await saveMatches("user-1", "acc-1", [], client);
    expect(result.saved).toBe(true);
    expect(calls.table).toBe(undefined);
  });

  it("chama upsert na tabela partidas com onConflict por conta", async () => {
    const { client, calls } = fakeClient();
    await saveMatches("user-1", "acc-1", [sampleMatch], client);
    expect(calls.table).toBe("partidas");
    expect(calls.upsertOpts.onConflict).toBe("riot_account_id,riot_match_id");
    expect(calls.upsertRows).toHaveLength(1);
    expect(calls.upsertRows[0].usuario_id).toBe("user-1");
    expect(calls.upsertRows[0].riot_account_id).toBe("acc-1");
  });

  it("devolve saved=false com mensagem de erro quando o Supabase falha", async () => {
    const { client } = fakeClient({ upsertResult: { error: { message: "conexão recusada" } } });
    const result = await saveMatches("user-1", "acc-1", [sampleMatch], client);
    expect(result.saved).toBe(false);
    expect(result.error).toBe("conexão recusada");
  });

  it("NÃO lança exceção quando o Supabase falha (análise não deve quebrar por isso)", async () => {
    const { client } = fakeClient({ upsertResult: { error: { message: "erro qualquer" } } });
    await saveMatches("user-1", "acc-1", [sampleMatch], client); // não deve lançar
  });
});

describe("getSavedMatches", () => {
  it("consulta a tabela certa, filtrando por riot_account_id e ordenando por data", async () => {
    const { client, calls } = fakeClient({ selectResult: { data: [], error: null } });
    await getSavedMatches("acc-1", 20, client);
    expect(calls.table).toBe("partidas");
    expect(calls.eqCol).toBe("riot_account_id");
    expect(calls.eqVal).toBe("acc-1");
    expect(calls.orderCol).toBe("data_partida");
    expect(calls.limitN).toBe(20);
  });

  it("converte as linhas devolvidas de volta para NormalizedMatch", async () => {
    const row = matchToRow("user-1", "acc-1", sampleMatch);
    const { client } = fakeClient({ selectResult: { data: [row], error: null } });
    const matches = await getSavedMatches("acc-1", 20, client);
    expect(matches).toHaveLength(1);
    expect(matches[0].matchId).toBe(sampleMatch.matchId);
    expect(matches[0].csMin).toBe(sampleMatch.csMin);
  });

  it("devolve array vazio (não lança) quando o Supabase devolve erro", async () => {
    const { client } = fakeClient({ selectResult: { data: null, error: { message: "falhou" } } });
    const matches = await getSavedMatches("acc-1", 20, client);
    expect(matches).toEqual([]);
  });
});
