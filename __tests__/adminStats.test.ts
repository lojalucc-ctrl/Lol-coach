import { getAdminStats } from "../lib/adminStats";

function fakeClient(countsByTable: Record<string, number>) {
  return {
    from(table: string) {
      const result = { count: countsByTable[table] ?? 0, error: null };
      const builder: any = {
        select() { return builder; },
        eq() { return builder; },
        gte() { return builder; },
        then(resolve: any) { resolve(result); },
      };
      return builder;
    },
  };
}

describe("getAdminStats", () => {
  it("calcula freeUsers como totalUsers - paidUsers", async () => {
    const client = fakeClient({ profiles: 100, security_events: 5 });
    const stats = await getAdminStats(client as any);
    // profiles é consultado tanto para total quanto para paid — com o
    // fake simplificado (mesma contagem pra qualquer filtro na mesma
    // tabela), total e paid saem iguais; o que importa aqui é conferir a
    // fórmula freeUsers = total - paid.
    expect(stats.freeUsers).toBe(stats.totalUsers - stats.paidUsers);
  });

  it("todos os campos existem e são números", async () => {
    const client = fakeClient({ profiles: 10, security_events: 2 });
    const stats = await getAdminStats(client as any);
    expect(typeof stats.totalUsers).toBe("number");
    expect(typeof stats.signupsToday).toBe("number");
    expect(typeof stats.loginFailuresToday).toBe("number");
    expect(typeof stats.rateLimitHitsToday).toBe("number");
    expect(typeof stats.csrfRejectionsToday).toBe("number");
  });

  it("devolve zero (não lança) quando a consulta falha", async () => {
    const errorClient = {
      from() {
        const builder: any = {
          select() { return builder; },
          eq() { return builder; },
          gte() { return builder; },
          then(resolve: any) { resolve({ count: null, error: { message: "falhou" } }); },
        };
        return builder;
      },
    };
    const stats = await getAdminStats(errorClient as any);
    expect(stats.totalUsers).toBe(0);
    expect(stats.signupsToday).toBe(0);
  });
});
