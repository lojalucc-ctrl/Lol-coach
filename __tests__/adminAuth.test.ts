import { requireAdmin } from "../lib/adminAuth";
import { createSession } from "../lib/session";

function fakeSupabase(isAdmin: boolean | null) {
  return {
    from(table: string) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        single() {
          if (isAdmin === null) return Promise.resolve({ data: null, error: { message: "not found" } });
          return Promise.resolve({ data: { is_admin: isAdmin }, error: null });
        },
      };
    },
  };
}

/** Mesmo Redis falso usado em session.test.ts, minimizado ao necessário aqui. */
function fakeRedis() {
  const store = new Map<string, { value: string; expiresAt: number | null }>();
  const sets = new Map<string, Set<string>>();
  return {
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      if (entry.expiresAt !== null && entry.expiresAt < Date.now()) {
        store.delete(key);
        return null;
      }
      return entry.value;
    },
    async set(key: string, value: string, opts?: { ex?: number }) {
      store.set(key, { value, expiresAt: opts?.ex ? Date.now() + opts.ex * 1000 : null });
      return "OK";
    },
    async del(key: string) {
      store.delete(key);
      return 1;
    },
    async sadd(key: string, member: string) {
      if (!sets.has(key)) sets.set(key, new Set());
      sets.get(key)!.add(member);
      return 1;
    },
    async smembers(key: string) {
      return Array.from(sets.get(key) ?? []);
    },
    async expire() {
      return 1;
    },
    async ttl() {
      return -1;
    },
  };
}

function reqWithCookie(token: string) {
  return { cookies: { lolcoach_session: token }, headers: {} };
}

describe("requireAdmin", () => {
  it("devolve null quando não há sessão nenhuma", async () => {
    const redis = fakeRedis();
    const result = await requireAdmin({ headers: {} } as any, fakeSupabase(true) as any, redis as any);
    expect(result).toBe(null);
  });

  it("devolve null quando a sessão existe mas o usuário NÃO é admin", async () => {
    const redis = fakeRedis();
    const token = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const result = await requireAdmin(reqWithCookie(token) as any, fakeSupabase(false) as any, redis as any);
    expect(result).toBe(null);
  });

  it("devolve os dados da sessão quando o usuário É admin", async () => {
    const redis = fakeRedis();
    const token = await createSession({ userId: "u1", email: "dono@lolcoach.com", displayName: "Dono", plan: "paid" }, redis as any);
    const result = await requireAdmin(reqWithCookie(token) as any, fakeSupabase(true) as any, redis as any);
    expect(result?.userId).toBe("u1");
    expect(result?.email).toBe("dono@lolcoach.com");
  });

  it("devolve null quando a consulta ao perfil falha/não encontra", async () => {
    const redis = fakeRedis();
    const token = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const result = await requireAdmin(reqWithCookie(token) as any, fakeSupabase(null) as any, redis as any);
    expect(result).toBe(null);
  });
});
