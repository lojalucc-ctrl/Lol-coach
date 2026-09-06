import { generateCsrfToken, csrfTokensMatch, verifyCsrf, readCsrfCookie, CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from "../lib/csrf";

describe("generateCsrfToken", () => {
  it("gera tokens diferentes a cada chamada", () => {
    const a = generateCsrfToken();
    const b = generateCsrfToken();
    expect(a).not.toEqual(b);
  });

  it("gera um token de tamanho consistente (32 bytes em hex = 64 chars)", () => {
    expect(generateCsrfToken()).toHaveLength(64);
  });
});

describe("csrfTokensMatch", () => {
  it("aceita quando os dois valores são iguais", () => {
    const t = generateCsrfToken();
    expect(csrfTokensMatch(t, t)).toBe(true);
  });

  it("rejeita quando os valores são diferentes", () => {
    expect(csrfTokensMatch(generateCsrfToken(), generateCsrfToken())).toBe(false);
  });

  it("rejeita quando falta um dos dois (undefined)", () => {
    expect(csrfTokensMatch(undefined, generateCsrfToken())).toBe(false);
    expect(csrfTokensMatch(generateCsrfToken(), undefined)).toBe(false);
    expect(csrfTokensMatch(undefined, undefined)).toBe(false);
  });

  it("rejeita strings de tamanhos diferentes sem lançar erro", () => {
    expect(csrfTokensMatch("abc", "abcdef")).toBe(false);
  });

  it("rejeita string vazia", () => {
    expect(csrfTokensMatch("", "")).toBe(false);
  });
});

describe("verifyCsrf", () => {
  it("aprova quando o header bate com o cookie", () => {
    const token = generateCsrfToken();
    const req: any = { cookies: { [CSRF_COOKIE_NAME]: token }, headers: { [CSRF_HEADER_NAME]: token } };
    expect(verifyCsrf(req)).toBe(true);
  });

  it("rejeita quando o header não bate com o cookie (ataque simulado)", () => {
    const req: any = {
      cookies: { [CSRF_COOKIE_NAME]: generateCsrfToken() },
      headers: { [CSRF_HEADER_NAME]: generateCsrfToken() }, // valor que um site malicioso "chutou"
    };
    expect(verifyCsrf(req)).toBe(false);
  });

  it("rejeita quando falta o header inteiro (requisição forjada sem conseguir ler o cookie)", () => {
    const req: any = { cookies: { [CSRF_COOKIE_NAME]: generateCsrfToken() }, headers: {} };
    expect(verifyCsrf(req)).toBe(false);
  });

  it("rejeita quando não existe cookie nenhum ainda", () => {
    const req: any = { cookies: {}, headers: { [CSRF_HEADER_NAME]: generateCsrfToken() } };
    expect(verifyCsrf(req)).toBe(false);
  });

  it("funciona também lendo do header Cookie bruto (fallback sem req.cookies)", () => {
    const token = generateCsrfToken();
    const req: any = { headers: { cookie: `${CSRF_COOKIE_NAME}=${token}`, [CSRF_HEADER_NAME]: token } };
    expect(verifyCsrf(req)).toBe(true);
  });
});

describe("readCsrfCookie", () => {
  it("lê o valor do cookie quando presente", () => {
    const token = generateCsrfToken();
    const req: any = { cookies: { [CSRF_COOKIE_NAME]: token } };
    expect(readCsrfCookie(req)).toBe(token);
  });

  it("devolve undefined quando ausente", () => {
    const req: any = { cookies: {}, headers: {} };
    expect(readCsrfCookie(req)).toBeFalsy();
  });
});
