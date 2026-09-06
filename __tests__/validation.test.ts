import { validateEmail, validatePassword, validateSignupInput, validateLoginInput, PASSWORD_MIN_LENGTH } from "../lib/validation";

describe("validateEmail", () => {
  it("aceita e-mail válido", () => expect(validateEmail("lucas@mkt4edu.com").valid).toBe(true));
  it("rejeita sem @", () => expect(validateEmail("lucasmkt4edu.com").valid).toBe(false));
  it("rejeita vazio", () => expect(validateEmail("").valid).toBe(false));
  it("rejeita sem domínio", () => expect(validateEmail("lucas@").valid).toBe(false));
  it("aceita com subdomínio", () => expect(validateEmail("lucas@mail.mkt4edu.com.br").valid).toBe(true));
});

describe("validatePassword", () => {
  it(`rejeita senha com menos de ${PASSWORD_MIN_LENGTH} caracteres`, () => expect(validatePassword("abc123").valid).toBe(false));
  it("aceita senha longa e simples, sem exigir símbolo/número/maiúscula", () => expect(validatePassword("banana laranja uva").valid).toBe(true));
  it("rejeita senha da lista de comuns", () => expect(validatePassword("password1").valid).toBe(false));
  it("rejeita senha vazia", () => expect(validatePassword("").valid).toBe(false));
});

describe("validateSignupInput", () => {
  it("cadastro válido passa", () => {
    const r = validateSignupInput({ displayName: "Lucas", email: "lucas@mkt4edu.com", password: "senhaseguraboa" });
    expect(r.valid).toBe(true);
  });
  it("acumula todos os erros (nome curto + email inválido + senha curta)", () => {
    const r = validateSignupInput({ displayName: "L", email: "invalido", password: "123" });
    expect(r.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe("validateLoginInput", () => {
  it("login válido passa", () => expect(validateLoginInput({ email: "a@b.com", password: "qualquercoisa" }).valid).toBe(true));
  it("login sem senha falha", () => expect(validateLoginInput({ email: "a@b.com", password: "" }).valid).toBe(false));
});
