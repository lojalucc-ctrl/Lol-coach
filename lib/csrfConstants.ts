/**
 * Só as constantes de nome de cookie/header — separadas de lib/csrf.ts de
 * propósito. lib/csrf.ts importa `crypto`/`http` (só existe no servidor);
 * se um arquivo do lado do cliente importasse qualquer coisa de lá, o
 * Next.js tentaria colocar esses módulos do Node no bundle do navegador e
 * quebraria o build. Este arquivo aqui não importa nada — é seguro dos
 * dois lados.
 */
export const CSRF_COOKIE_NAME = "lolcoach_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";
