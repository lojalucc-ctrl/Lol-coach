import { hashPassword, verifyPassword } from "../lib/passwordHash";

describe("hashPassword / verifyPassword", () => {
  it("verifica corretamente a senha certa", () => {
    const stored = hashPassword("minhaSenhaSegura123");
    expect(verifyPassword("minhaSenhaSegura123", stored)).toBe(true);
  });

  it("rejeita a senha errada", () => {
    const stored = hashPassword("minhaSenhaSegura123");
    expect(verifyPassword("senhaErrada456", stored)).toBe(false);
  });

  it("nunca guarda a senha em texto puro no valor armazenado", () => {
    const stored = hashPassword("senhaBemFacilDeReconhecer");
    expect(stored).not.toContain("senhaBemFacilDeReconhecer");
  });

  it("duas senhas iguais geram hashes diferentes (salt único por usuário)", () => {
    const a = hashPassword("mesmaSenha123");
    const b = hashPassword("mesmaSenha123");
    expect(a).not.toEqual(b);
    // mas ambos continuam validando a mesma senha original
    expect(verifyPassword("mesmaSenha123", a)).toBe(true);
    expect(verifyPassword("mesmaSenha123", b)).toBe(true);
  });

  it("formato salva salt e hash separados por dois-pontos", () => {
    const stored = hashPassword("qualquerSenha123");
    const parts = stored.split(":");
    expect(parts).toHaveLength(2);
  });

  it("rejeita valor armazenado corrompido/incompleto sem lançar erro", () => {
    expect(verifyPassword("qualquer", "hash-sem-salt-valido")).toBe(false);
    expect(verifyPassword("qualquer", "")).toBe(false);
  });
});
