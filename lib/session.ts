/**
 * Sessão de usuário via cookie httpOnly com token opaco (não é JWT de
 * propósito): o cookie carrega só um ID aleatório de 32 bytes — os dados
 * reais (userId, email, plan) ficam guardados no Redis, nunca no cookie
 * em si. Isso evita qualquer risco de adulteração do lado do cliente (o
 * pior que dá pra fazer com o cookie é adivinhar outro token aleatório,
 * o que é inviável computacionalmente).
 *
 * MUDANÇA IMPORTANTE: isto ficava em memória do processo (com o truque
 * do `global`) até esta etapa — funcionava bem num servidor único
 * (Docker/dev), mas quebrava de um jeito imprevisível na Vercel, onde
 * cada requisição pode cair numa instância serverless diferente, sem
 * memória compartilhada. Agora usa Redis (Upstash), que é compartilhado
 * de verdade entre todas as instâncias.
 *
 * NOTA DE VALIDAÇÃO: a chamada de rede real ao Upstash não pôde ser
 * testada neste ambiente (sem acesso à internet do projeto real). A
 * lógica foi testada com um cliente Redis falso — ver __tests__/session.test.ts.
 */
import { randomBytes } from "crypto";
import type { IncomingMessage, ServerResponse } from "http";
import type { Plan } from "./planGate";
import { getRedis } from "./redisClient";

const COOKIE_NAME = "lolcoach_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 horas

export interface SessionData {
  userId: string;
  email: string;
  displayName: string;
  plan: Plan;
}

function sessionKey(token: string): string {
  return `session:${token}`;
}
function userSessionsKey(userId: string): string {
  return `user_sessions:${userId}`;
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
  return raw as T; // o SDK real às vezes já devolve o objeto desserializado
}

export async function createSession(data: SessionData, client = getRedis()): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await client.set(sessionKey(token), JSON.stringify(data), { ex: SESSION_TTL_SECONDS });

  // Guarda uma referência (session -> usuário) só para permitir atualizar
  // o plano de TODAS as sessões ativas de um usuário de uma vez (ver
  // updateSessionsPlan, usado no upgrade de plano). TTL um pouco maior que
  // o da própria sessão, só para essa lista não crescer para sempre com
  // tokens já expirados.
  await client.sadd(userSessionsKey(data.userId), token);
  await client.expire(userSessionsKey(data.userId), SESSION_TTL_SECONDS + 60);

  return token;
}

export async function getSession(token: string | undefined, client = getRedis()): Promise<SessionData | null> {
  if (!token) return null;
  const raw = await client.get(sessionKey(token));
  return parseState<SessionData>(raw);
}

export async function destroySession(token: string | undefined, client = getRedis()): Promise<void> {
  if (!token) return;
  await client.del(sessionKey(token));
}

/** Atualiza o plano de todas as sessões ativas de um usuário (ex.: após upgrade). */
export async function updateSessionsPlan(userId: string, plan: Plan, client = getRedis()): Promise<void> {
  const tokens = (await client.smembers(userSessionsKey(userId))) as string[] | null;
  if (!tokens || tokens.length === 0) return;

  for (const token of tokens) {
    const raw = await client.get(sessionKey(token));
    const data = parseState<SessionData>(raw);
    if (!data) continue; // sessão já expirou — ignora, não precisa limpar (o TTL já cuida disso)

    data.plan = plan;
    const ttl = await client.ttl(sessionKey(token));
    await client.set(sessionKey(token), JSON.stringify(data), { ex: ttl > 0 ? ttl : SESSION_TTL_SECONDS });
  }
}

/**
 * Derruba TODAS as sessões ativas de um usuário — chamada depois de uma
 * troca de senha (lib/authService.ts::resetPassword). Sem isso, se uma
 * conta fosse invadida e a vítima trocasse a senha achando que resolveu o
 * problema, a sessão do invasor continuaria válida normalmente até o TTL
 * de 12h vencer sozinho — a troca de senha precisa "chutar todo mundo pra
 * fora", inclusive o próprio usuário (que vai precisar logar de novo com
 * a senha nova, o que é o comportamento esperado/seguro).
 */
export async function destroyAllUserSessions(userId: string, client = getRedis()): Promise<void> {
  const tokens = (await client.smembers(userSessionsKey(userId))) as string[] | null;
  if (!tokens || tokens.length === 0) return;

  for (const token of tokens) {
    await client.del(sessionKey(token));
  }
  await client.del(userSessionsKey(userId));
}

// ---------------------------------------------------------------------------
// Sessão PENDENTE de 2FA — estado intermediário entre "senha certa" e
// "sessão de verdade criada". Fica só alguns minutos no Redis (TTL curto)
// e é apagada assim que usada uma vez (ou expira sozinha) — nunca vira uma
// sessão de fato sem o segundo fator confirmado.
// ---------------------------------------------------------------------------

const PENDING_2FA_TTL_SECONDS = 5 * 60; // 5 minutos para digitar o código

export interface Pending2FAData {
  userId: string;
  email: string;
  displayName: string;
  plan: Plan;
}

function pending2faKey(token: string): string {
  return `pending2fa:${token}`;
}

export async function createPendingTwoFactor(data: Pending2FAData, client = getRedis()): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await client.set(pending2faKey(token), JSON.stringify(data), { ex: PENDING_2FA_TTL_SECONDS });
  return token;
}

export async function getPendingTwoFactor(token: string | undefined, client = getRedis()): Promise<Pending2FAData | null> {
  if (!token) return null;
  const raw = await client.get(pending2faKey(token));
  return parseState<Pending2FAData>(raw);
}

export async function destroyPendingTwoFactor(token: string | undefined, client = getRedis()): Promise<void> {
  if (!token) return;
  await client.del(pending2faKey(token));
}

// ---------------------- cookie helpers (sem depender de pacote externo) ----------------------

export function setSessionCookie(res: ServerResponse, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  const parts = [
    `${COOKIE_NAME}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isProd) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res: ServerResponse): void {
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`);
}

export function readSessionToken(req: IncomingMessage & { cookies?: Partial<Record<string, string>> }): string | undefined {
  // Next.js já popula req.cookies nas API Routes — mas fazemos um fallback
  // manual lendo o header Cookie, para o caso deste módulo ser usado fora
  // do contexto de uma API Route padrão (ex.: em testes).
  if (req.cookies && req.cookies[COOKIE_NAME]) return req.cookies[COOKIE_NAME];

  const header = req.headers?.cookie;
  if (!header) return undefined;
  const match = header.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE_NAME}=`));
  return match ? match.substring(COOKIE_NAME.length + 1) : undefined;
}
