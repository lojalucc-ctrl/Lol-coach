/**
 * Versão MOCK do serviço de autenticação — usada enquanto o Supabase não
 * está conectado. Implementa exatamente o mesmo contrato de
 * `authService.ts` (mesmos nomes de função, mesmos formatos de entrada e
 * saída, mesma classe ServiceError), então trocar para a versão real mais
 * tarde é só mudar o import nas API Routes — nenhum outro código muda.
 *
 * Ao contrário do mock, este arquivo já aplica as regras de segurança de
 * verdade: hash de senha (scrypt, ver passwordHash.ts), rate limiting de
 * tentativas de login (ver rateLimiter.ts) e mensagens de erro genéricas
 * que não revelam se um e-mail existe na base — tudo conforme a seção
 * 11.1 do documento de planejamento.
 */
import { validateSignupInput, validateLoginInput } from "./validation";
import type { SignupInput, LoginInput } from "./validation";
import { hashPassword, verifyPassword } from "./passwordHash";
import { findUserByEmail, createUser, updateUserPlan } from "./mockUserStore";
import { checkMockRateLimit, recordMockFailure, recordMockSuccess } from "./mockRateLimiter";
import type { Plan } from "./planGate";

export class ServiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AuthResult {
  userId: string;
  email: string;
  displayName: string;
  plan: Plan;
}

export async function signUp(input: SignupInput): Promise<AuthResult> {
  const validation = validateSignupInput(input);
  if (!validation.valid) {
    throw new ServiceError(400, validation.errors.join(" "));
  }

  const email = input.email.trim().toLowerCase();
  if (findUserByEmail(email)) {
    throw new ServiceError(409, "Já existe uma conta com esse e-mail.");
  }

  const passwordHash = hashPassword(input.password);
  const user = createUser({ email, displayName: input.displayName, passwordHash });
  return { userId: user.id, email: user.email, displayName: user.displayName, plan: user.plan };
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const validation = validateLoginInput(input);
  if (!validation.valid) {
    throw new ServiceError(400, validation.errors.join(" "));
  }

  const email = input.email.trim().toLowerCase();

  const rl = await checkMockRateLimit(email);
  if (!rl.allowed) {
    throw new ServiceError(429, `Muitas tentativas de login. Tente novamente em ${rl.retryAfterSeconds} segundos.`);
  }

  const user = findUserByEmail(email);
  // Mesma mensagem genérica nos dois ramos (usuário não existe OU senha
  // errada) — não dá para um atacante descobrir quais e-mails têm conta.
  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    await recordMockFailure(email);
    throw new ServiceError(401, "E-mail ou senha inválidos.");
  }

  await recordMockSuccess(email);
  return { userId: user.id, email: user.email, displayName: user.displayName, plan: user.plan };
}

/**
 * MOCK de upgrade de plano — substitui, por enquanto, uma integração real
 * de pagamento (Stripe, Mercado Pago, etc.). Marcado bem visível para não
 * ser confundido com um fluxo de cobrança de verdade.
 *
 * TODO(pagamento real): trocar por um webhook de confirmação de pagamento
 * do gateway escolhido, chamando updateUserPlan só depois da confirmação
 * (nunca liberar o plano pago direto a partir de uma chamada do cliente).
 */
export async function mockUpgradeToPaid(userId: string): Promise<AuthResult> {
  const user = updateUserPlan(userId, "paid");
  if (!user) throw new ServiceError(404, "Usuário não encontrado.");
  return { userId: user.id, email: user.email, displayName: user.displayName, plan: user.plan };
}
