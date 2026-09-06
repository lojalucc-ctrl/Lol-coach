import { getEliteBenchmark } from "../lib/roleBenchmarkRepository";

const TOP_BRACKET_ID = 4;
const PRATA_BRACKET_ID = 1;

function fakeClient(rows: Record<string, any>) {
  // rows é indexado por `${rota}:${elo_referencia}` -> metricas_medias (ou undefined = não existe)
  const client: any = {
    from(table: string) {
      return {
        select() {
          return {
            eq(col1: string, val1: string) {
              return {
                eq(col2: string, val2: string) {
                  return {
                    single() {
                      const key = `${val1}:${val2}`;
                      const metricas = rows[key];
                      if (!metricas) return Promise.resolve({ data: null, error: { message: "not found" } });
                      return Promise.resolve({ data: { metricas_medias: metricas }, error: null });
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
  return client;
}

const BOA_AMOSTRA = { csMin: 6.95, vision: 25.1, kda: 4.47, killPart: 0.5, deaths: 5.4, amostras: 45 };

describe("getEliteBenchmark", () => {
  it("devolve o dado real quando existe com amostra suficiente (bracket do topo, CHALLENGER_GM_MASTER)", async () => {
    const client = fakeClient({ "JUNGLE:CHALLENGER_GM_MASTER": BOA_AMOSTRA });
    const result = await getEliteBenchmark("JUNGLE", TOP_BRACKET_ID, client);
    expect(result).toEqual(BOA_AMOSTRA);
  });

  it("cai pro fallback DIAMOND_I_EMERALD_I quando CHALLENGER_GM_MASTER não existe (bracket do topo)", async () => {
    const client = fakeClient({ "TOP:DIAMOND_I_EMERALD_I": BOA_AMOSTRA });
    const result = await getEliteBenchmark("TOP", TOP_BRACKET_ID, client);
    expect(result).toEqual(BOA_AMOSTRA);
  });

  it("DESDE 25/08/2026: busca dado real de brackets mais baixos também (ex.: Prata)", async () => {
    const client = fakeClient({ "MIDDLE:PRATA": BOA_AMOSTRA });
    const result = await getEliteBenchmark("MIDDLE", PRATA_BRACKET_ID, client);
    expect(result).toEqual(BOA_AMOSTRA);
  });

  it("SEGURANÇA: devolve null quando a amostra é pequena demais pra confiar (< 15)", async () => {
    const client = fakeClient({ "TOP:CHALLENGER_GM_MASTER": { ...BOA_AMOSTRA, amostras: 3 } });
    const result = await getEliteBenchmark("TOP", TOP_BRACKET_ID, client);
    expect(result).toBe(null);
  });

  it("devolve null quando nenhuma fonte tem dado pra essa rota+bracket (nunca coletado ainda)", async () => {
    const client = fakeClient({});
    const result = await getEliteBenchmark("SUPPORT" as any, PRATA_BRACKET_ID, client);
    expect(result).toBe(null);
  });

  it("SEGURANÇA: devolve null (não quebra) quando o dado salvo está incompleto/malformado", async () => {
    const client = fakeClient({ "MIDDLE:CHALLENGER_GM_MASTER": { csMin: 7.0 } }); // faltam campos
    const result = await getEliteBenchmark("MIDDLE", TOP_BRACKET_ID, client);
    expect(result).toBe(null);
  });

  it("devolve null (não quebra) pra um bracketId sem nenhuma referência de elo configurada", async () => {
    const client = fakeClient({});
    const result = await getEliteBenchmark("TOP", 99, client);
    expect(result).toBe(null);
  });
});
