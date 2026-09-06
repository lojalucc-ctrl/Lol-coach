import { isEmailAlreadyRegistered } from "../lib/authService";

describe("isEmailAlreadyRegistered", () => {
  it("detecta pelo erro explícito quando o Supabase devolve um (status 422)", () => {
    expect(isEmailAlreadyRegistered({ status: 422, message: "algo" }, null)).toBe(true);
  });

  it("detecta pelo erro explícito quando a mensagem menciona 'already registered'", () => {
    expect(isEmailAlreadyRegistered({ status: 400, message: "User already registered" }, null)).toBe(true);
  });

  it("NÃO detecta um erro genérico não relacionado a duplicidade", () => {
    expect(isEmailAlreadyRegistered({ status: 500, message: "erro interno qualquer" }, null)).toBe(false);
  });

  it("BUG REAL CORRIGIDO: detecta e-mail duplicado mesmo sem erro nenhum, via identities vazio (comportamento real do Supabase para e-mail já confirmado)", () => {
    expect(isEmailAlreadyRegistered(null, { identities: [] })).toBe(true);
  });

  it("NÃO trata como duplicado quando identities tem itens (cadastro novo de verdade)", () => {
    expect(isEmailAlreadyRegistered(null, { identities: [{ id: "x" }] })).toBe(false);
  });

  it("NÃO trata como duplicado quando identities é undefined (alguns retornos do Supabase não incluem o campo)", () => {
    expect(isEmailAlreadyRegistered(null, { identities: undefined })).toBe(false);
  });

  it("não lança erro quando user é null/undefined", () => {
    expect(isEmailAlreadyRegistered(null, null)).toBe(false);
    expect(isEmailAlreadyRegistered(undefined, undefined)).toBe(false);
  });
});
