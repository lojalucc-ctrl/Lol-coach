import { logSecurityEvent } from "../lib/securityLog";

function fakeClient(opts: { insertResult?: any } = {}) {
  const calls: any = {};
  const client: any = {
    from(table: string) {
      calls.table = table;
      return {
        insert(row: any) {
          calls.row = row;
          return Promise.resolve(opts.insertResult ?? { error: null });
        },
      };
    },
  };
  return { client, calls };
}

describe("logSecurityEvent", () => {
  it("grava na tabela security_events com o tipo certo", async () => {
    const { client, calls } = fakeClient();
    await logSecurityEvent("login_success", { email: "a@b.com", userId: "u1", ip: "1.2.3.4" }, client);
    expect(calls.table).toBe("security_events");
    expect(calls.row.event_type).toBe("login_success");
    expect(calls.row.email).toBe("a@b.com");
    expect(calls.row.user_id).toBe("u1");
    expect(calls.row.ip).toBe("1.2.3.4");
  });

  it("guarda campos extras dentro de metadata, não soltos na linha", async () => {
    const { client, calls } = fakeClient();
    await logSecurityEvent("login_failed", { email: "a@b.com", reason: "senha errada" }, client);
    expect(calls.row.metadata).toEqual({ reason: "senha errada" });
  });

  it("metadata fica null quando não há campos extras", async () => {
    const { client, calls } = fakeClient();
    await logSecurityEvent("csrf_rejected", { ip: "1.2.3.4" }, client);
    expect(calls.row.metadata).toBe(null);
  });

  it("NÃO lança exceção quando o Supabase falha (não pode derrubar login/cadastro)", async () => {
    const { client } = fakeClient({ insertResult: { error: { message: "erro qualquer" } } });
    await logSecurityEvent("login_success", { email: "a@b.com" }, client); // não deve lançar
  });

  it("campos ausentes viram null, não undefined (consistência no banco)", async () => {
    const { client, calls } = fakeClient();
    await logSecurityEvent("signup_success", {}, client);
    expect(calls.row.user_id).toBe(null);
    expect(calls.row.email).toBe(null);
    expect(calls.row.ip).toBe(null);
  });
});
