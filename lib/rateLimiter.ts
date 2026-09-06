/**
 * Limite de tentativas de login com atraso progressivo (exponential
 * backoff) — ver seção 11.1 do documento de planejamento (boas práticas de
 * OWASP/NIST): dificulta força bruta e credential stuffing sem precisar de
 * CAPTCHA nem serviço externo.
 *
 * MUDANÇA IMPORTANTE: isto ficava em memória do processo (com o truque do
 * `global`) até esta etapa — funcionava num servidor único, mas não
 * protegia de verdade na Vercel (cada requisição pode cair numa instância
 * serverless diferente, sem memória compartilhada — um atacante
 * conseguiria contornar o limite facilmente). Agora usa Redis (Upstash),
 * compartilhado de verdade entre todas as instâncias, com TTL nativo
 * fazendo a limpeza automática (não precisa de faxina manual).
 *
 * NOTA DE VALIDAÇÃO: a chamada de rede real ao Upstash não pôde ser
 * testada neste ambiente. A lógica foi testada com um cliente Redis falso
 * — ver __tests__/rateLimiter.test.ts.
 */
import { getRedis } from "./redisClient";

export interface RateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface AttemptState {
  failures: number;
  lockedUntil: number; // epoch ms; 0 = não bloqueado
}

const MAX_FREE_ATTEMPTS = 5; // até 5 tentativas sem nenhum atraso
const BASE_DELAY_MS = 1000; // a partir da 6ª tentativa, começa em 1s
const MAX_DELAY_MS = 5 * 60 * 1000; // nunca passa de 5 minutos de bloqueio
const LOGIN_KEY_TTL_SECONDS = 15 * 60; // um pouco mais que o teto de bloqueio — a chave se autolimpa

function normalizeKey(key: string): string {
  return key.trim().toLowerCase();
}
function loginKey(key: string): string {
  return `ratelimit:login:${normalizeKey(key)}`;
}

function parseState<T>(raw: unknown): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
}

export async function checkRateLimit(key: string, now: number = Date.now(), client = getRedis()): Promise<RateLimitStatus> {
  const raw = await client.get(loginKey(key));
  const state = parseState<AttemptState>(raw);
  if (!state) return { allowed: true, retryAfterSeconds: 0 };

  if (state.lockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.ceil((state.lockedUntil - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function recordFailure(key: string, now: number = Date.now(), client = getRedis()): Promise<RateLimitStatus> {
  const raw = await client.get(loginKey(key));
  const state: AttemptState = parseState<AttemptState>(raw) ?? { failures: 0, lockedUntil: 0 };
  state.failures += 1;

  if (state.failures > MAX_FREE_ATTEMPTS) {
    const extraFailures = state.failures - MAX_FREE_ATTEMPTS;
    const delay = Math.min(BASE_DELAY_MS * Math.pow(2, extraFailures - 1), MAX_DELAY_MS);
    state.lockedUntil = now + delay;
  }

  await client.set(loginKey(key), JSON.stringify(state), { ex: LOGIN_KEY_TTL_SECONDS });
  return checkRateLimit(key, now, client);
}

export async function recordSuccess(key: string, client = getRedis()): Promise<void> {
  await client.del(loginKey(key));
}

// ---------------------------------------------------------------------------
// Limitador de janela fixa — usado para cadastro, recuperação de senha e
// outras ações onde o que importa é "quantas vezes no total", não "quantas
// falhas seguidas" (diferente do login, onde uma tentativa CERTA reseta o
// contador). Aqui toda tentativa conta, tenha dado certo ou não.
// ---------------------------------------------------------------------------

interface WindowState {
  count: number;
  windowStart: number; // epoch ms
}

function windowKey(key: string): string {
  return `ratelimit:window:${normalizeKey(key)}`;
}

/**
 * Confere e já registra uma tentativa numa janela de tempo fixa. Ex.:
 * checkFixedWindowLimit("signup:1.2.3.4", 5, 60*60*1000) permite até 5
 * cadastros por hora vindos do mesmo IP.
 */
export async function checkFixedWindowLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  now: number = Date.now(),
  client = getRedis()
): Promise<RateLimitStatus> {
  const k = windowKey(key);
  const raw = await client.get(k);
  const state = parseState<WindowState>(raw);
  const windowSeconds = Math.ceil(windowMs / 1000);

  if (!state || now - state.windowStart >= windowMs) {
    await client.set(k, JSON.stringify({ count: 1, windowStart: now }), { ex: windowSeconds });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (state.count >= maxAttempts) {
    const retryAfterSeconds = Math.ceil((state.windowStart + windowMs - now) / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  state.count += 1;
  const remainingTtl = Math.max(1, Math.ceil((state.windowStart + windowMs - now) / 1000));
  await client.set(k, JSON.stringify(state), { ex: remainingTtl });
  return { allowed: true, retryAfterSeconds: 0 };
}
