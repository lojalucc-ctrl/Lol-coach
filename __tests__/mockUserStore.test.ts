import {
  findUserByEmail,
  findUserById,
  createUser,
  updateUserPlan,
  __resetMockUserStore,
} from "../lib/mockUserStore";

describe("mockUserStore", () => {
  beforeEach(() => {
    __resetMockUserStore();
  });

  it("cria um usuário novo sempre como plan=free", () => {
    const u = createUser({ email: "lucas@mkt4edu.com", displayName: "Lucas", passwordHash: "hash-fake" });
    expect(u.plan).toBe("free");
    expect(u.id).toBeTruthy();
  });

  it("encontra por e-mail, normalizando maiúsculas/espaços", () => {
    createUser({ email: "Lucas@MKT4EDU.com", displayName: "Lucas", passwordHash: "hash-fake" });
    const found = findUserByEmail("  lucas@mkt4edu.com  ".trim());
    expect(found).toBeTruthy();
    expect(found?.email).toBe("lucas@mkt4edu.com");
  });

  it("devolve null para e-mail não cadastrado", () => {
    expect(findUserByEmail("naoexiste@teste.com")).toBe(null);
  });

  it("encontra por id depois de criado", () => {
    const created = createUser({ email: "a@b.com", displayName: "A", passwordHash: "x" });
    const found = findUserById(created.id);
    expect(found?.email).toBe("a@b.com");
  });

  it("updateUserPlan muda o plano e reflete na busca subsequente", () => {
    const created = createUser({ email: "a@b.com", displayName: "A", passwordHash: "x" });
    expect(created.plan).toBe("free");
    updateUserPlan(created.id, "paid");
    const found = findUserByEmail("a@b.com");
    expect(found?.plan).toBe("paid");
  });

  it("updateUserPlan com id inexistente devolve null sem lançar erro", () => {
    expect(updateUserPlan("id-que-nao-existe", "paid")).toBe(null);
  });

  it("__resetMockUserStore limpa todos os usuários", () => {
    createUser({ email: "a@b.com", displayName: "A", passwordHash: "x" });
    __resetMockUserStore();
    expect(findUserByEmail("a@b.com")).toBe(null);
  });
});
