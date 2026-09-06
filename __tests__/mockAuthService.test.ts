import { signUp, login, mockUpgradeToPaid, ServiceError } from "../lib/mockAuthService";
import { __resetMockUserStore } from "../lib/mockUserStore";
import { __resetMockRateLimiter } from "../lib/mockRateLimiter";

describe("mockAuthService.signUp", () => {
  beforeEach(() => {
    __resetMockUserStore();
    __resetMockRateLimiter();
  });

  it("cria um usuário válido com plano free", async () => {
    const result = await signUp({ displayName: "Lucas", email: "lucas@mkt4edu.com", password: "senhaBemLonga123" });
    expect(result.plan).toBe("free");
    expect(result.email).toBe("lucas@mkt4edu.com");
  });

  it("rejeita e-mail duplicado com 409", async () => {
    await signUp({ displayName: "Lucas", email: "lucas@mkt4edu.com", password: "senhaBemLonga123" });
    await expect(signUp({ displayName: "Outro", email: "lucas@mkt4edu.com", password: "outraSenhaLonga1" })).rejects.toThrow();
  });

  it("erro de e-mail duplicado tem status 409", async () => {
    await signUp({ displayName: "Lucas", email: "dup@teste.com", password: "senhaBemLonga123" });
    try {
      await signUp({ displayName: "Outro", email: "dup@teste.com", password: "outraSenhaLonga1" });
      throw new Error("deveria ter lançado ServiceError");
    } catch (e) {
      expect(e).toBeInstanceOf(ServiceError);
      expect((e as ServiceError).status).toBe(409);
    }
  });

  it("rejeita senha curta (regra NIST/OWASP) com 400", async () => {
    try {
      await signUp({ displayName: "Lucas", email: "novo@teste.com", password: "123" });
      throw new Error("deveria ter lançado ServiceError");
    } catch (e) {
      expect((e as ServiceError).status).toBe(400);
    }
  });
});

describe("mockAuthService.login", () => {
  beforeEach(async () => {
    __resetMockUserStore();
    __resetMockRateLimiter();
    await signUp({ displayName: "Lucas", email: "lucas@mkt4edu.com", password: "senhaCorreta123" });
  });

  it("loga com sucesso com a senha certa", async () => {
    const result = await login({ email: "lucas@mkt4edu.com", password: "senhaCorreta123" });
    expect(result.email).toBe("lucas@mkt4edu.com");
    expect(result.plan).toBe("free");
  });

  it("rejeita senha errada com 401 e mensagem genérica", async () => {
    try {
      await login({ email: "lucas@mkt4edu.com", password: "senhaErrada999" });
      throw new Error("deveria ter lançado ServiceError");
    } catch (e) {
      expect((e as ServiceError).status).toBe(401);
      expect((e as ServiceError).message).toBe("E-mail ou senha inválidos.");
    }
  });

  it("e-mail inexistente devolve a MESMA mensagem/status que senha errada (não revela se a conta existe)", async () => {
    let msgSenhaErrada = "";
    let msgEmailInexistente = "";
    try {
      await login({ email: "lucas@mkt4edu.com", password: "errada" });
    } catch (e) {
      msgSenhaErrada = (e as ServiceError).message;
    }
    try {
      await login({ email: "naoexiste@teste.com", password: "qualquer123" });
    } catch (e) {
      msgEmailInexistente = (e as ServiceError).message;
    }
    expect(msgSenhaErrada).toBe(msgEmailInexistente);
  });

  it("bloqueia com 429 depois de várias tentativas erradas seguidas", async () => {
    for (let i = 0; i < 6; i++) {
      try { await login({ email: "lucas@mkt4edu.com", password: "errada" + i }); } catch {}
    }
    try {
      await login({ email: "lucas@mkt4edu.com", password: "errada-final" });
      throw new Error("deveria ter lançado ServiceError 429");
    } catch (e) {
      expect((e as ServiceError).status).toBe(429);
    }
  });

  it("login correto reseta o contador de tentativas falhas", async () => {
    try { await login({ email: "lucas@mkt4edu.com", password: "errada" }); } catch {}
    try { await login({ email: "lucas@mkt4edu.com", password: "errada" }); } catch {}
    // acerta antes de bloquear
    const result = await login({ email: "lucas@mkt4edu.com", password: "senhaCorreta123" });
    expect(result.email).toBe("lucas@mkt4edu.com");
  });
});

describe("mockAuthService.mockUpgradeToPaid", () => {
  beforeEach(() => {
    __resetMockUserStore();
    __resetMockRateLimiter();
  });

  it("muda o plano de free para paid", async () => {
    const signed = await signUp({ displayName: "Lucas", email: "lucas@mkt4edu.com", password: "senhaBemLonga123" });
    const upgraded = await mockUpgradeToPaid(signed.userId);
    expect(upgraded.plan).toBe("paid");
  });

  it("usuário inexistente lança 404", async () => {
    try {
      await mockUpgradeToPaid("id-fantasma");
      throw new Error("deveria ter lançado ServiceError 404");
    } catch (e) {
      expect((e as ServiceError).status).toBe(404);
    }
  });
});
