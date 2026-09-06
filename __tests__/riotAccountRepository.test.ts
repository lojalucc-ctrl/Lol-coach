import {
  getUserProfile,
  isOnboardingComplete,
  listAccounts,
  getAccount,
  getActiveAccount,
  addAccount,
  completeAccountOnboarding,
  setActiveAccount,
} from "../lib/riotAccountRepository";

/** Cliente Supabase falso — roteia por tabela para simular profiles e
 * riot_accounts na mesma "instância" de banco, como o Supabase real faz. */
function fakeClient(state: { profile?: any; accounts?: any[] } = {}) {
  const profile = state.profile ?? null;
  let accounts = state.accounts ?? [];
  const calls: any = { updates: [] };

  const client: any = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select() {
            return {
              eq(_col: string, _val: any) {
                return { single: () => Promise.resolve(profile ? { data: profile, error: null } : { data: null, error: { message: "not found" } }) };
              },
            };
          },
          update(obj: any) {
            calls.updates.push({ table: "profiles", obj });
            Object.assign(profile ?? {}, obj);
            return { eq: () => Promise.resolve({ error: null }) };
          },
        };
      }

      if (table === "riot_accounts") {
        return {
          select() {
            return {
              eq(col1: string, val1: any) {
                const chain = {
                  eq(col2: string, val2: any) {
                    return {
                      single: () => {
                        const found = accounts.find((a) => a[col1] === val1 && a[col2] === val2);
                        return Promise.resolve(found ? { data: found, error: null } : { data: null, error: { message: "not found" } });
                      },
                    };
                  },
                  order() {
                    return Promise.resolve({ data: accounts.filter((a) => a[col1] === val1), error: null });
                  },
                };
                return chain;
              },
            };
          },
          insert(obj: any) {
            calls.insertObj = obj;
            return {
              select() {
                return {
                  single() {
                    if (accounts.some((a) => a.riot_puuid === obj.riot_puuid && a.usuario_id === obj.usuario_id)) {
                      return Promise.resolve({ data: null, error: { code: "23505", message: "duplicate key" } });
                    }
                    const row = { id: "new-acc-id", apelido: null, rota_main: null, elo_objetivo: null, tempo_disponivel_min_semana: null, ritmo_sugerido_min_semana: null, onboarding_completed_em: null, criado_em: "2026-08-21T00:00:00.000Z", ...obj };
                    accounts.push(row);
                    return Promise.resolve({ data: row, error: null });
                  },
                };
              },
            };
          },
          update(obj: any) {
            calls.updates.push({ table: "riot_accounts", obj });
            return {
              eq(col1: string, val1: any) {
                return {
                  eq(col2: string, val2: any) {
                    const acc = accounts.find((a) => a[col1] === val1 && a[col2] === val2);
                    if (acc) Object.assign(acc, obj);
                    return Promise.resolve({ error: null });
                  },
                };
              },
            };
          },
        };
      }

      throw new Error("tabela inesperada: " + table);
    },
  };

  return { client, calls, getAccounts: () => accounts };
}

const BASE_ACCOUNT = {
  id: "acc-1",
  usuario_id: "user-1",
  apelido: null,
  riot_game_name: "Testador",
  riot_tag_line: "BR1",
  riot_region: "br1",
  riot_puuid: "puuid-1",
  rota_main: "MIDDLE",
  elo_objetivo: "DIAMOND",
  tempo_disponivel_min_semana: 300,
  ritmo_sugerido_min_semana: 240,
  onboarding_completed_em: "2026-08-20T10:00:00.000Z",
  criado_em: "2026-08-20T09:00:00.000Z",
};

describe("getUserProfile / isOnboardingComplete", () => {
  it("converte a linha para UserProfile", async () => {
    const { client } = fakeClient({ profile: { id: "user-1", active_riot_account_id: "acc-1", onboarding_completed_em: "2026-08-20T10:00:00.000Z" } });
    const profile = await getUserProfile("user-1", client);
    expect(profile).toEqual({ userId: "user-1", activeRiotAccountId: "acc-1", onboardingCompletedAt: "2026-08-20T10:00:00.000Z" });
  });

  it("isOnboardingComplete false quando onboarding_completed_em é null", async () => {
    const { client } = fakeClient({ profile: { id: "user-1", active_riot_account_id: null, onboarding_completed_em: null } });
    expect(await isOnboardingComplete("user-1", client)).toBe(false);
  });
});

describe("listAccounts / getAccount", () => {
  it("lista só as contas do usuário", async () => {
    const { client } = fakeClient({ accounts: [BASE_ACCOUNT, { ...BASE_ACCOUNT, id: "acc-2", usuario_id: "user-2" }] });
    const accounts = await listAccounts("user-1", client);
    expect(accounts).toHaveLength(1);
    expect(accounts[0].id).toBe("acc-1");
    expect(accounts[0].mainRole).toBe("MIDDLE");
  });

  it("getAccount devolve null se a conta não pertence ao usuário", async () => {
    const { client } = fakeClient({ accounts: [BASE_ACCOUNT] });
    const account = await getAccount("acc-1", "outro-user", client);
    expect(account).toBe(null);
  });
});

describe("getActiveAccount", () => {
  it("usa active_riot_account_id quando setado", async () => {
    const { client } = fakeClient({
      profile: { id: "user-1", active_riot_account_id: "acc-1", onboarding_completed_em: "x" },
      accounts: [BASE_ACCOUNT],
    });
    const account = await getActiveAccount("user-1", client);
    expect(account?.id).toBe("acc-1");
  });

  it("cai de volta para a primeira conta se active_riot_account_id não resolver", async () => {
    const { client } = fakeClient({
      profile: { id: "user-1", active_riot_account_id: null, onboarding_completed_em: null },
      accounts: [BASE_ACCOUNT],
    });
    const account = await getActiveAccount("user-1", client);
    expect(account?.id).toBe("acc-1");
  });

  it("devolve null se o usuário não tem nenhuma conta", async () => {
    const { client } = fakeClient({ profile: { id: "user-1", active_riot_account_id: null, onboarding_completed_em: null }, accounts: [] });
    const account = await getActiveAccount("user-1", client);
    expect(account).toBe(null);
  });
});

describe("addAccount", () => {
  it("cria uma nova conta vinculada ao usuário", async () => {
    const { client } = fakeClient({ accounts: [] });
    const result = await addAccount("user-1", { gameName: "Novo", tagLine: "BR1", region: "br1", puuid: "puuid-novo" }, client);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.account.riotGameName).toBe("Novo");
      expect(result.account.userId).toBe("user-1");
    }
  });

  it("PERMITE usuários DIFERENTES vincularem a mesma conta de LoL (ver sql/008_allow_shared_riot_account_schema.sql)", async () => {
    const { client } = fakeClient({ accounts: [BASE_ACCOUNT] }); // BASE_ACCOUNT pertence a "user-1"
    const result = await addAccount("user-2", { gameName: "X", tagLine: "Y", region: "br1", puuid: "puuid-1" }, client);
    expect(result.ok).toBe(true);
  });

  it("BLOQUEIA o MESMO usuário vinculando a mesma conta de LoL duas vezes", async () => {
    const { client } = fakeClient({ accounts: [BASE_ACCOUNT] }); // BASE_ACCOUNT pertence a "user-1"
    const result = await addAccount("user-1", { gameName: "X", tagLine: "Y", region: "br1", puuid: "puuid-1" }, client);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.duplicate).toBe(true);
      expect(result.error).toContain("Você já tem essa conta");
    }
  });
});

describe("completeAccountOnboarding", () => {
  it("salva rota/objetivo/tempo/ritmo na conta e marca como ativa", async () => {
    const { client, calls } = fakeClient({
      profile: { id: "user-1", active_riot_account_id: null, onboarding_completed_em: null },
      accounts: [{ ...BASE_ACCOUNT, rota_main: null, onboarding_completed_em: null }],
    });
    const result = await completeAccountOnboarding(
      "acc-1",
      "user-1",
      { mainRole: "TOP", eloObjetivo: "PLATINUM", tempoDisponivelMinSemana: 300, ritmoSugeridoMinSemana: 240 },
      client
    );
    expect(result.ok).toBe(true);
    const accountUpdate = calls.updates.find((u: any) => u.table === "riot_accounts");
    expect(accountUpdate.obj.rota_main).toBe("TOP");
    const profileUpdate = calls.updates.find((u: any) => u.table === "profiles");
    expect(profileUpdate.obj.active_riot_account_id).toBe("acc-1");
    expect(typeof profileUpdate.obj.onboarding_completed_em).toBe("string");
  });

  it("não sobrescreve onboarding_completed_em do usuário se ele já existia (conta adicional)", async () => {
    const { client, calls } = fakeClient({
      profile: { id: "user-1", active_riot_account_id: "acc-1", onboarding_completed_em: "2026-01-01T00:00:00.000Z" },
      accounts: [BASE_ACCOUNT, { ...BASE_ACCOUNT, id: "acc-2", rota_main: null, onboarding_completed_em: null }],
    });
    await completeAccountOnboarding(
      "acc-2",
      "user-1",
      { mainRole: "SUPPORT" as any, eloObjetivo: "GOLD", tempoDisponivelMinSemana: 120, ritmoSugeridoMinSemana: 96 },
      client
    );
    const profileUpdate = calls.updates.find((u: any) => u.table === "profiles");
    expect(profileUpdate.obj.onboarding_completed_em).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("setActiveAccount", () => {
  it("troca a conta ativa quando a conta pertence ao usuário", async () => {
    const { client, calls } = fakeClient({
      profile: { id: "user-1", active_riot_account_id: "acc-1", onboarding_completed_em: "x" },
      accounts: [BASE_ACCOUNT, { ...BASE_ACCOUNT, id: "acc-2" }],
    });
    const result = await setActiveAccount("user-1", "acc-2", client);
    expect(result.ok).toBe(true);
    const profileUpdate = calls.updates.find((u: any) => u.table === "profiles");
    expect(profileUpdate.obj.active_riot_account_id).toBe("acc-2");
  });

  it("recusa trocar para uma conta que não é do usuário", async () => {
    const { client } = fakeClient({
      profile: { id: "user-1", active_riot_account_id: "acc-1", onboarding_completed_em: "x" },
      accounts: [{ ...BASE_ACCOUNT, usuario_id: "outro-user" }],
    });
    const result = await setActiveAccount("user-1", "acc-1", client);
    expect(result.ok).toBe(false);
  });
});
