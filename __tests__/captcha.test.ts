import { verifyCaptcha } from "../lib/captcha";

const ORIGINAL_SECRET = process.env.TURNSTILE_SECRET_KEY;
const ORIGINAL_FETCH = (global as any).fetch;

function mockFetch(responseBody: any, shouldThrow = false) {
  (global as any).fetch = async () => {
    if (shouldThrow) throw new Error("falha de rede simulada");
    return { json: async () => responseBody };
  };
}

function restoreEnv() {
  if (ORIGINAL_SECRET === undefined) delete process.env.TURNSTILE_SECRET_KEY;
  else process.env.TURNSTILE_SECRET_KEY = ORIGINAL_SECRET;
  (global as any).fetch = ORIGINAL_FETCH;
}

describe("verifyCaptcha", () => {
  beforeEach(() => {
    restoreEnv();
  });

  it("pula a verificação (passa) quando TURNSTILE_SECRET_KEY não está configurada", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const result = await verifyCaptcha("qualquer-token");
    expect(result.passed).toBe(true);
    expect(result.reason).toBe("captcha_not_configured");
  });

  it("rejeita quando a chave está configurada mas o token está ausente", async () => {
    process.env.TURNSTILE_SECRET_KEY = "chave-de-teste";
    const result = await verifyCaptcha(undefined);
    expect(result.passed).toBe(false);
    expect(result.reason).toBe("missing_token");
  });

  it("aceita quando a Cloudflare confirma sucesso", async () => {
    process.env.TURNSTILE_SECRET_KEY = "chave-de-teste";
    mockFetch({ success: true });
    const result = await verifyCaptcha("token-valido");
    expect(result.passed).toBe(true);
  });

  it("rejeita quando a Cloudflare devolve success=false", async () => {
    process.env.TURNSTILE_SECRET_KEY = "chave-de-teste";
    mockFetch({ success: false, "error-codes": ["invalid-input-response"] });
    const result = await verifyCaptcha("token-invalido");
    expect(result.passed).toBe(false);
    expect(result.reason).toContain("invalid-input-response");
  });

  it("rejeita (não deixa passar) se a chamada de rede falhar", async () => {
    process.env.TURNSTILE_SECRET_KEY = "chave-de-teste";
    mockFetch(null, true);
    const result = await verifyCaptcha("token-qualquer");
    expect(result.passed).toBe(false);
    expect(result.reason).toBe("verification_request_failed");
  });
});
