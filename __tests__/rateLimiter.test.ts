import { checkRateLimit, recordFailure, recordSuccess, checkFixedWindowLimit } from "../lib/rateLimiter";

/** Redis falso — só get/set/del, que é tudo que rateLimiter.ts usa. */
function fakeRedis() {
  const store = new Map<string, { value: string; expiresAt: number | null }>();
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
      const expiresAt = opts?.ex ? Date.now() + opts.ex * 1000 : null;
      store.set(key, { value, expiresAt });
      return "OK";
    },
    async del(key: string) {
      const existed = store.has(key);
      store.delete(key);
      return existed ? 1 : 0;
    },
  };
}

describe("rateLimiter", () => {
  it("permite as primeiras tentativas sem bloqueio", async () => {
    const redis = fakeRedis();
    const key = "teste1@teste.com";
    for (let i = 0; i < 5; i++) {
      expect((await checkRateLimit(key, undefined, redis as any)).allowed).toBe(true);
      await recordFailure(key, undefined, redis as any);
    }
  });

  it("bloqueia depois de exceder o limite de tentativas livres", async () => {
    const redis = fakeRedis();
    const key = "teste2@teste.com";
    const now = 1_000_000;
    let status;
    for (let i = 0; i < 6; i++) {
      status = await recordFailure(key, now, redis as any);
    }
    expect(status!.allowed).toBe(false);
    expect(status!.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("o atraso cresce a cada nova falha (backoff exponencial)", async () => {
    const redis = fakeRedis();
    const key = "teste3@teste.com";
    const now = 1_000_000;
    for (let i = 0; i < 6; i++) await recordFailure(key, now, redis as any);
    const first = (await checkRateLimit(key, now, redis as any)).retryAfterSeconds;

    // simula que o tempo passou e o bloqueio anterior já expirou, e falha de novo
    const later = now + (first + 1) * 1000;
    await recordFailure(key, later, redis as any);
    const second = (await checkRateLimit(key, later, redis as any)).retryAfterSeconds;

    expect(second).toBeGreaterThanOrEqual(first);
  });

  it("nunca ultrapassa o teto máximo de bloqueio (5 minutos)", async () => {
    const redis = fakeRedis();
    const key = "teste4@teste.com";
    const now = 1_000_000;
    for (let i = 0; i < 30; i++) await recordFailure(key, now, redis as any);
    const status = await checkRateLimit(key, now, redis as any);
    expect(status.retryAfterSeconds).toBeLessThanOrEqual(300);
  });

  it("recordSuccess libera o bloqueio imediatamente", async () => {
    const redis = fakeRedis();
    const key = "teste5@teste.com";
    const now = 1_000_000;
    for (let i = 0; i < 6; i++) await recordFailure(key, now, redis as any);
    expect((await checkRateLimit(key, now, redis as any)).allowed).toBe(false);

    await recordSuccess(key, redis as any);
    expect((await checkRateLimit(key, now, redis as any)).allowed).toBe(true);
  });

  it("chaves diferentes (e-mails diferentes) não se afetam", async () => {
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 6; i++) await recordFailure("vitima@teste.com", now, redis as any);
    expect((await checkRateLimit("outro@teste.com", now, redis as any)).allowed).toBe(true);
  });

  it("normaliza a chave (case/espaços) — mesmo e-mail não escapa do bloqueio trocando maiúsculas", async () => {
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 6; i++) await recordFailure("Vitima@Teste.com", now, redis as any);
    expect((await checkRateLimit("  vitima@teste.com  ", now, redis as any)).allowed).toBe(false);
  });
});

describe("checkFixedWindowLimit", () => {
  it("permite até o teto de tentativas dentro da janela", async () => {
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect((await checkFixedWindowLimit("signup:1.2.3.4", 5, 60_000, now, redis as any)).allowed).toBe(true);
    }
  });

  it("bloqueia a partir da 6ª tentativa dentro da mesma janela", async () => {
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) await checkFixedWindowLimit("signup:1.2.3.4", 5, 60_000, now, redis as any);
    const sixth = await checkFixedWindowLimit("signup:1.2.3.4", 5, 60_000, now, redis as any);
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("libera de novo depois que a janela expira", async () => {
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) await checkFixedWindowLimit("signup:1.2.3.4", 5, 60_000, now, redis as any);
    const later = now + 60_001; // passou da janela de 60s
    expect((await checkFixedWindowLimit("signup:1.2.3.4", 5, 60_000, later, redis as any)).allowed).toBe(true);
  });

  it("conta tentativas com sucesso IGUAL a com falha — diferente do login", async () => {
    // Simula 5 cadastros bem-sucedidos seguidos do mesmo IP: o 6º ainda
    // deve ser bloqueado, porque aqui não existe "recordSuccess" que reseta.
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) await checkFixedWindowLimit("signup:5.6.7.8", 5, 60_000, now, redis as any);
    expect((await checkFixedWindowLimit("signup:5.6.7.8", 5, 60_000, now, redis as any)).allowed).toBe(false);
  });

  it("chaves diferentes (IPs diferentes) não se afetam", async () => {
    const redis = fakeRedis();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) await checkFixedWindowLimit("signup:9.9.9.9", 5, 60_000, now, redis as any);
    expect((await checkFixedWindowLimit("signup:8.8.8.8", 5, 60_000, now, redis as any)).allowed).toBe(true);
  });
});
