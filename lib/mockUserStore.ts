/**
 * Armazenamento de usuários EM MEMÓRIA — mock enquanto a persistência real
 * (Supabase, ver sql/001_schema.sql) não está conectada.
 *
 * DE PROPÓSITO tem exatamente a mesma forma de dados que a tabela
 * `profiles` real + o `auth.users` do Supabase seriam: id, email,
 * displayName, plan, criado em. Trocar isso por uma tabela de verdade mais
 * tarde é questão de reimplementar estas 4 funções com queries reais —
 * quem chama (mockAuthService.ts) não muda.
 *
 * LIMITAÇÃO CONHECIDA (mock): os dados vivem só na memória do processo do
 * servidor Next.js — reiniciar o `npm run dev`/container apaga todos os
 * usuários cadastrados. Isso é esperado nesta fase.
 *
 * DETALHE IMPORTANTE (bug corrigido): o Map precisa viver em `global`, não
 * como uma variável comum de módulo. Em modo de desenvolvimento, o Next.js
 * compila cada rota de API de forma um tanto independente — uma variável
 * de módulo comum podia acabar virando cópias diferentes entre
 * /api/auth/signup e /api/auth/login, fazendo login "não achar" um usuário
 * que o cadastro tinha acabado de criar. `global` é genuinamente único por
 * processo Node, então resolve isso.
 */
import { randomUUID } from "crypto";
import type { Plan } from "./planGate";

export interface MockUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  plan: Plan;
  createdAt: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __lolcoachMockUsers: Map<string, MockUser> | undefined;
}

// Guardado em `global` de propósito — ver nota acima. Sobrevive enquanto o
// processo do servidor estiver de pé, independente de qual rota de API foi
// compilada primeiro.
const usersByEmail: Map<string, MockUser> = global.__lolcoachMockUsers ?? (global.__lolcoachMockUsers = new Map());

export function findUserByEmail(email: string): MockUser | null {
  return usersByEmail.get(email.trim().toLowerCase()) ?? null;
}

export function findUserById(id: string): MockUser | null {
  for (const user of usersByEmail.values()) {
    if (user.id === id) return user;
  }
  return null;
}

export function createUser(params: { email: string; displayName: string; passwordHash: string }): MockUser {
  const email = params.email.trim().toLowerCase();
  const user: MockUser = {
    id: randomUUID(),
    email,
    displayName: params.displayName.trim(),
    passwordHash: params.passwordHash,
    plan: "free", // todo usuário novo nasce free — mesma regra do trigger SQL real
    createdAt: new Date().toISOString(),
  };
  usersByEmail.set(email, user);
  return user;
}

export function updateUserPlan(id: string, plan: Plan): MockUser | null {
  const user = findUserById(id);
  if (!user) return null;
  user.plan = plan;
  usersByEmail.set(user.email, user);
  return user;
}

/** Só para os testes — reseta o store entre execuções. */
export function __resetMockUserStore(): void {
  usersByEmail.clear();
}
