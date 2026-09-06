/**
 * Versão em memória do rate limiter de login — usada SÓ por
 * lib/mockAuthService.ts (que não está mais em produção, ver comentário
 * lá). Existe separada de lib/rateLimiter.ts de propósito: depois que
 * este migrou para Redis (etapa de produção/Vercel), a versão mock devia
 * continuar 100% autocontida, sem precisar de nenhum serviço externo —
 * era essa a ideia original dela.
 *
 * Mesmo algoritmo de lib/rateLimiter.ts (backoff exponencial), só que
 * guardado em `global` em vez de Redis.
 */

interface AttemptState {
  failures: number;
  lockedUntil: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __lolcoachMockRateLimiter: Map<string, AttemptState> | undefined;
}

const attempts: Map<string, AttemptState> =
  global.__lolcoachMockRateLimiter ?? (global.__lolcoachMockRateLimiter = new Map());

const MAX_FREE_ATTEMPTS = 5;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 5 * 60 * 1000;

export interface RateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
}

function normalizeKey(key: string): string {
  return key.trim().toLowerCase();
}

export function checkMockRateLimit(key: string, now: number = Date.now()): RateLimitStatus {
  const state = attempts.get(normalizeKey(key));
  if (!state) return { allowed: true, retryAfterSeconds: 0 };
  if (state.lockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordMockFailure(key: string, now: number = Date.now()): RateLimitStatus {
  const normalized = normalizeKey(key);
  const state = attempts.get(normalized) ?? { failures: 0, lockedUntil: 0 };
  state.failures += 1;
  if (state.failures > MAX_FREE_ATTEMPTS) {
    const extra = state.failures - MAX_FREE_ATTEMPTS;
    state.lockedUntil = now + Math.min(BASE_DELAY_MS * Math.pow(2, extra - 1), MAX_DELAY_MS);
  }
  attempts.set(normalized, state);
  return checkMockRateLimit(key, now);
}

export function recordMockSuccess(key: string): void {
  attempts.delete(normalizeKey(key));
}

/** Só para os testes. */
export function __resetMockRateLimiter(): void {
  attempts.clear();
}
