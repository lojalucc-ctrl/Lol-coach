/**
 * Este teste reproduz especificamente o bug relatado: em modo de
 * desenvolvimento, o Next.js pode compilar cada rota de API de forma
 * independente, fazendo um módulo com estado em memória "comum"
 * (`const map = new Map()`) virar cópias diferentes entre rotas — o
 * cadastro criava o usuário numa cópia, o login procurava em outra vazia.
 *
 * Não dá para reproduzir a compilação separada do Next.js num teste
 * Node puro, mas dá para simular o efeito equivalente: invalidar o
 * cache de módulos do Node e recarregar — se o dado sobreviver (porque
 * está em `global`, não numa variável de módulo comum), a correção está
 * funcionando.
 */
describe("mockUserStore — sobrevive a reinstanciação do módulo (bug do Next.js dev)", () => {
  it("um usuário criado antes de 'recarregar' o módulo continua visível depois", () => {
    const path = require.resolve("../lib/mockUserStore");

    // Primeira "instância" do módulo — cria o usuário (equivalente ao que
    // a rota /api/auth/signup faz).
    delete require.cache[path];
    const store1 = require("../lib/mockUserStore");
    store1.__resetMockUserStore();
    store1.createUser({ email: "lucas@mkt4edu.com", displayName: "Lucas", passwordHash: "hash-fake" });

    // Invalida o cache do Node e recarrega o módulo do zero — simula o
    // efeito de duas rotas de API compiladas separadamente pelo Next.js.
    delete require.cache[path];
    const store2 = require("../lib/mockUserStore");

    const found = store2.findUserByEmail("lucas@mkt4edu.com");
    expect(found).toBeTruthy();
    expect(found.email).toBe("lucas@mkt4edu.com");

    store2.__resetMockUserStore();
  });
});
