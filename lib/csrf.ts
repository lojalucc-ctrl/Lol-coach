/**
 * Proteção CSRF — padrão "double-submit cookie", a forma mais simples e
 * confiável de fazer isso sem precisar guardar estado extra no servidor.
 *
 * Como funciona: ao carregar o site, o servidor manda um cookie com um
 * valor aleatório (CSRF_COOKIE_NAME) — esse cookie NÃO é httpOnly de
 * propósito, porque o JavaScript da nossa própria página precisa
 * conseguir ler o valor dele. A cada requisição que muda estado (POST),
 * o frontend reenvia esse mesmo valor num header (X-CSRF-Token). O
 * servidor só aceita a requisição se o valor do header bater com o valor
 * do cookie.
 *
 * Por que isso protege: um site malicioso, rodando em outra aba, consegue
 * fazer o navegador da vítima mandar uma requisição pro nosso backend
 * (isso o navegador permite) — mas esse site malicioso NÃO consegue ler o
 * valor do nosso cookie (a política de mesma origem do navegador impede),
 * então não tem como ele descobrir qual valor colocar no header. Sem o
 * header batendo com o cookie, a requisição é recusada.
 *
 * Isso é uma camada ADICIONAL — o cookie de sessão (lib/session.ts) já
 * usa SameSite=Lax, que sozinho já bloqueia boa parte dos ataques CSRF
 * "clássicos" (formulário automático em outro site). O CSRF token cobre
 * os casos que o SameSite não cobre sozinho (navegadores mais antigos,
 * configurações não-padrão, etc.) — defesa em profundidade.
 */
import { randomBytes, timingSafeEqual } from "crypto";
import type { IncomingMessage, ServerResponse } from "http";
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from "./csrfConstants";

export { CSRF_COOKIE_NAME, CSRF_HEADER_NAME };

export function generateCsrfToken(): string {
  return randomBytes(32).toString("hex");
}

/** Compara os dois valores em tempo constante (evita timing attack, mesmo
 * sendo um detalhe pequeno aqui). */
export function csrfTokensMatch(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

export function setCsrfCookie(res: ServerResponse, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  const parts = [
    `${CSRF_COOKIE_NAME}=${token}`,
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${12 * 60 * 60}`, // mesma janela da sessão (12h)
    // SEM HttpOnly — o JavaScript da página precisa ler este valor.
  ];
  if (isProd) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function readCookie(req: IncomingMessage & { cookies?: Partial<Record<string, string>> }, name: string): string | undefined {
  if (req.cookies && req.cookies[name]) return req.cookies[name];
  const header = req.headers?.cookie;
  if (!header) return undefined;
  const match = header.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return match ? match.substring(name.length + 1) : undefined;
}

/**
 * Confere se a requisição tem um CSRF token válido — chame no topo de
 * toda API Route que muda estado (POST/PUT/DELETE) e dependa de cookie
 * para autenticação. Devolve true/false; quem chama decide o que fazer
 * (normalmente: 403 se false).
 */
export function verifyCsrf(req: IncomingMessage & { cookies?: Partial<Record<string, string>>; headers: any }): boolean {
  const cookieToken = readCookie(req, CSRF_COOKIE_NAME);
  const headerToken = req.headers[CSRF_HEADER_NAME] as string | undefined;
  return csrfTokensMatch(cookieToken, headerToken);
}

export function readCsrfCookie(req: IncomingMessage & { cookies?: Partial<Record<string, string>> }): string | undefined {
  return readCookie(req, CSRF_COOKIE_NAME);
}
