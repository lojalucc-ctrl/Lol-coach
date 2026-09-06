import {
  createSession,
  getSession,
  destroySession,
  updateSessionsPlan,
  destroyAllUserSessions,
  createPendingTwoFactor,
  getPendingTwoFactor,
  destroyPendingTwoFactor,
  readSessionToken,
} from "../lib/session";

/** Redis falso — implementa só o subconjunto de comandos que lib/session.ts usa. */
function fakeRedis() {
  const store = new Map<string, { value: string; expiresAt: number | null }>();
  const sets = new Map<string, Set<string>>();

  function isExpired(key: string): boolean {
    const entry = store.get(key);
    if (!entry) return true;
    if (entry.expiresAt !== null && entry.expiresAt < Date.now()) {
      store.delete(key);
      return true;
    }
    return false;
  }

  return {
    async get(key: string) {
      if (isExpired(key)) return null;
      return store.get(key)?.value ?? null;
    },
    async set(key: string, value: string, opts?: { ex?: number }) {
      const expiresAt = opts?.ex ? Date.now() + opts.ex * 1000 : null;
      store.set(key, { value, expiresAt });
      return "OK";
    },
    async del(key: string) {
      const existed = store.has(key);
      store.delete(key);
      return existed ? 1 : 0;
    },
    async sadd(key: string, member: string) {
      if (!sets.has(key)) sets.set(key, new Set());
      sets.get(key)!.add(member);
      return 1;
    },
    async smembers(key: string) {
      return Array.from(sets.get(key) ?? []);
    },
    async expire(_key: string, _seconds: number) {
      return 1; // não precisa simular TTL do set para os testes de sessão
    },
    async ttl(key: string) {
      const entry = store.get(key);
      if (!entry || entry.expiresAt === null) return -1;
      return Math.ceil((entry.expiresAt - Date.now()) / 1000);
    },
  };
}

describe("session store", () => {
  it("cria uma sessão e consegue recuperá-la pelo token", async () => {
    const redis = fakeRedis();
    const token = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const session = await getSession(token, redis as any);
    expect(session?.userId).toBe("u1");
    expect(session?.plan).toBe("free");
  });

  it("devolve null para token inexistente", async () => {
    const redis = fakeRedis();
    expect(await getSession("token-que-nao-existe", redis as any)).toBe(null);
  });

  it("devolve null para token undefined (sem cookie)", async () => {
    const redis = fakeRedis();
    expect(await getSession(undefined, redis as any)).toBe(null);
  });

  it("cada sessão criada tem um token diferente", async () => {
    const redis = fakeRedis();
    const data = { userId: "u1", email: "a@b.com", displayName: "A", plan: "free" as const };
    const t1 = await createSession(data, redis as any);
    const t2 = await createSession(data, redis as any);
    expect(t1).not.toEqual(t2);
  });

  it("destroySession invalida o token imediatamente", async () => {
    const redis = fakeRedis();
    const token = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    await destroySession(token, redis as any);
    expect(await getSession(token, redis as any)).toBe(null);
  });

  it("updateSessionsPlan atualiza o plano em todas as sessões ativas do usuário", async () => {
    const redis = fakeRedis();
    const data = { userId: "u1", email: "a@b.com", displayName: "A", plan: "free" as const };
    const t1 = await createSession(data, redis as any);
    const t2 = await createSession(data, redis as any);
    await updateSessionsPlan("u1", "paid", redis as any);
    expect((await getSession(t1, redis as any))?.plan).toBe("paid");
    expect((await getSession(t2, redis as any))?.plan).toBe("paid");
  });

  it("updateSessionsPlan não afeta sessões de outro usuário", async () => {
    const redis = fakeRedis();
    const t1 = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const t2 = await createSession({ userId: "u2", email: "c@d.com", displayName: "C", plan: "free" }, redis as any);
    await updateSessionsPlan("u1", "paid", redis as any);
    expect((await getSession(t1, redis as any))?.plan).toBe("paid");
    expect((await getSession(t2, redis as any))?.plan).toBe("free");
  });

  it("sessão apagada não é mais válida", async () => {
    const redis = fakeRedis();
    const token = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    await destroySession(token, redis as any);
    expect(await getSession(token, redis as any)).toBe(null);
  });

  it("sessão com TTL já vencido (simulado no Redis falso) some sozinha", async () => {
    const redis = fakeRedis();
    await redis.set(
      "session:token-curto",
      JSON.stringify({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }),
      { ex: -1 }
    );
    expect(await getSession("token-curto", redis as any)).toBe(null);
  });
});

describe("destroyAllUserSessions — usado após troca de senha", () => {
  it("derruba TODAS as sessões ativas do usuário de uma vez", async () => {
    const redis = fakeRedis();
    const t1 = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const t2 = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);

    await destroyAllUserSessions("u1", redis as any);

    expect(await getSession(t1, redis as any)).toBe(null);
    expect(await getSession(t2, redis as any)).toBe(null);
  });

  it("não afeta sessões de outros usuários", async () => {
    const redis = fakeRedis();
    const tVitima = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const tOutro = await createSession({ userId: "u2", email: "c@d.com", displayName: "C", plan: "free" }, redis as any);

    await destroyAllUserSessions("u1", redis as any);

    expect(await getSession(tVitima, redis as any)).toBe(null);
    expect(await getSession(tOutro, redis as any)).toBeTruthy();
  });

  it("usuário sem sessão nenhuma não lança erro (idempotente)", async () => {
    const redis = fakeRedis();
    await destroyAllUserSessions("usuario-sem-sessao", redis as any);
  });

  it("depois de derrubar, criar uma sessão nova pro mesmo usuário funciona normalmente", async () => {
    const redis = fakeRedis();
    await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    await destroyAllUserSessions("u1", redis as any);

    const novoToken = await createSession({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const session = await getSession(novoToken, redis as any);
    expect(session?.userId).toBe("u1");
  });
});

describe("sessão pendente de 2FA — estado entre senha certa e código confirmado", () => {
  it("cria uma sessão pendente e consegue recuperar os dados", async () => {
    const redis = fakeRedis();
    const token = await createPendingTwoFactor({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const data = await getPendingTwoFactor(token, redis as any);
    expect(data?.userId).toBe("u1");
  });

  it("devolve null para token inexistente ou undefined", async () => {
    const redis = fakeRedis();
    expect(await getPendingTwoFactor("token-que-nao-existe", redis as any)).toBe(null);
    expect(await getPendingTwoFactor(undefined, redis as any)).toBe(null);
  });

  it("destroyPendingTwoFactor invalida o token imediatamente (uso único)", async () => {
    const redis = fakeRedis();
    const token = await createPendingTwoFactor({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    await destroyPendingTwoFactor(token, redis as any);
    expect(await getPendingTwoFactor(token, redis as any)).toBe(null);
  });

  it("cada chamada gera um token diferente", async () => {
    const redis = fakeRedis();
    const t1 = await createPendingTwoFactor({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    const t2 = await createPendingTwoFactor({ userId: "u1", email: "a@b.com", displayName: "A", plan: "free" }, redis as any);
    expect(t1).not.toEqual(t2);
  });
});

describe("readSessionToken", () => {
  it("lê o token de req.cookies quando o Next.js já populou", () => {
    const req: any = { cookies: { lolcoach_session: "abc123" }, headers: {} };
    expect(readSessionToken(req)).toBe("abc123");
  });

  it("faz fallback pro header Cookie quando req.cookies não existe", () => {
    const req: any = { headers: { cookie: "outro=1; lolcoach_session=xyz789; mais=2" } };
    expect(readSessionToken(req)).toBe("xyz789");
  });

  it("devolve undefined quando não há cookie nenhum", () => {
    const req: any = { headers: {} };
    expect(readSessionToken(req)).toBeFalsy();
  });
});
