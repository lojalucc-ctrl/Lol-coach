import { getUsageOverview } from "../lib/usageTracking";

function fakeClient(counts: Record<string, number>) {
  return {
    from(table: string) {
      return {
        select(_cols: string, _opts: any) {
          return Promise.resolve({ count: counts[table] ?? 0, error: null });
        },
      };
    },
  };
}

describe("getUsageOverview", () => {
  it("devolve os 3 provedores esperados", async () => {
    const client = fakeClient({ profiles: 10, partidas: 50, security_events: 200 });
    const result = await getUsageOverview(client as any);
    const providers = result.map((r) => r.provider);
    expect(providers).toEqual(["supabase", "upstash", "vercel"]);
  });

  it("todos os provedores têm link de gerenciamento (nunca fica sem saída)", async () => {
    const client = fakeClient({});
    const result = await getUsageOverview(client as any);
    result.forEach((r) => {
      expect(r.manageUrl.length).toBeGreaterThan(0);
      expect(r.manageUrl).toContain("https://");
    });
  });

  it("supabase inclui as métricas calculadas por nós, com os valores certos", async () => {
    const client = fakeClient({ profiles: 7, partidas: 42, security_events: 999 });
    const result = await getUsageOverview(client as any);
    const supabase = result.find((r) => r.provider === "supabase")!;
    expect(supabase.computedMetrics).toBeTruthy();
    const byLabel = Object.fromEntries(supabase.computedMetrics!.map((m) => [m.label, m.value]));
    expect(byLabel["Usuários cadastrados"]).toBe(7);
    expect(byLabel["Partidas salvas"]).toBe(42);
    expect(byLabel["Eventos de segurança registrados"]).toBe(999);
  });

  it("nenhum provedor é marcado como automatizado (nenhuma API confirmada disponível)", async () => {
    const client = fakeClient({});
    const result = await getUsageOverview(client as any);
    result.forEach((r) => expect(r.automated).toBe(false));
  });

  it("erro ao contar linhas não derruba a função — devolve 0 e segue", async () => {
    const client = {
      from() {
        return { select: () => Promise.resolve({ count: null, error: { message: "falhou" } }) };
      },
    };
    const result = await getUsageOverview(client as any);
    const supabase = result.find((r) => r.provider === "supabase")!;
    supabase.computedMetrics!.forEach((m) => expect(m.value).toBe(0));
  });
});
