import { CSRF_COOKIE_NAME } from "./csrfConstants";

/**
 * Wrapper de fetch para chamadas que mudam estado (POST) — lê o valor do
 * cookie de CSRF (não-httpOnly, dá pra ler por aqui) e já manda no header
 * certo, pra toda tela não precisar reimplementar isso na mão.
 *
 * Este arquivo roda no NAVEGADOR — não importe nada de lib/csrf.ts aqui
 * (aquele usa `crypto`/`http`, que só existem no servidor).
 */
function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((row) => row.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : undefined;
}

export interface ApiResult<T = any> {
  ok: boolean;
  status: number;
  data: T;
}

export async function apiPost<T = any>(url: string, body?: any): Promise<ApiResult<T>> {
  const csrfToken = getCookie(CSRF_COOKIE_NAME);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** GET não muda estado no servidor, então não precisa de token CSRF —
 * só um wrapper fino pra devolver o mesmo formato { ok, status, data }
 * de apiPost, sem cada tela reimplementar o parse de erro na mão. */
export async function apiGet<T = any>(url: string): Promise<ApiResult<T>> {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** Garante que o cookie de CSRF já existe antes do usuário enviar
 * qualquer formulário — chame isso uma vez ao montar páginas com POST
 * (login, cadastro, esqueci senha). */
export async function ensureCsrfCookie(): Promise<void> {
  if (getCookie(CSRF_COOKIE_NAME)) return;
  await fetch("/api/csrf");
}
