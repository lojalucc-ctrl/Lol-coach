/**
 * Serviço de autenticação REAL — usa o Supabase Auth de verdade, com
 * confirmação de e-mail de verdade antes do primeiro login.
 *
 * Detalhe técnico importante que mudou a arquitetura desta versão: o
 * método `supabase.auth.admin.createUser` (usado numa versão anterior)
 * NÃO dispara e-mail de confirmação nenhum, mesmo com email_confirm=false
 * — isso só é responsabilidade do método de cadastro "normal"
 * (`auth.signUp`, do cliente público). Por isso o cadastro agora usa o
 * cliente público, não o admin.
 *
 * NOTA DE VALIDAÇÃO: não pôde ser compilado neste ambiente (sem
 * @supabase/supabase-js instalado via npm, rede do sandbox bloqueia o
 * registro). A sintaxe segue a API pública documentada do Supabase. Antes
 * de considerar isso pronto, rode `npx tsc --noEmit` no projeto real.
 */
import { getSupabaseAdmin } from "./supabaseAdmin";
import { getSupabasePublic } from "./supabasePublic";
import { validateSignupInput, validateLoginInput, validatePassword } from "./validation";
import type { SignupInput, LoginInput } from "./validation";
import { checkRateLimit, recordFailure, recordSuccess, checkFixedWindowLimit } from "./rateLimiter";
import { verifyCaptcha } from "./captcha";
import { destroyAllUserSessions, createPendingTwoFactor, getPendingTwoFactor, destroyPendingTwoFactor } from "./session";
import { generateTotpSecret, getTotpUri, verifyTotpCode, generateRecoveryCodes } from "./totp";
import { hashPassword, verifyPassword } from "./passwordHash";
import type { Plan } from "./planGate";

export class ServiceError extends Error {
  status: number;
  /** Código estável opcional, pro frontend reagir de forma confiável sem
   * precisar comparar o texto da mensagem (que pode mudar). */
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AuthResult {
  userId: string;
  email: string;
  displayName: string;
  plan: Plan;
}

export interface SignupResult {
  /** true = e-mail de confirmação foi enviado; ainda NÃO pode logar. */
  needsEmailConfirmation: boolean;
  email: string;
}

/** URL base do site, usada para montar o link de retorno do e-mail de
 * confirmação. Em desenvolvimento cai em localhost por padrão. */
function getSiteUrl(): string {
  return process.env.SITE_URL ?? "http://localhost:3000";
}

const SIGNUP_MAX_PER_HOUR = 5; // por IP
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const RESET_MAX_PER_HOUR = 5; // por IP — evita usar o formulário pra floodar a caixa de entrada de terceiros
const RESET_WINDOW_MS = 60 * 60 * 1000;

export interface SignupOptions {
  ip?: string;
  captchaToken?: string;
}

/**
 * Detecta se a resposta do Supabase Auth indica que o e-mail já existe —
 * função pura, separada da chamada de rede real, pra poder ser testada
 * sem precisar mockar Supabase inteiro.
 *
 * Dois caminhos possíveis, ver comentário completo na chamada em signUp():
 * 1. Supabase devolveu um erro explícito (nem sempre acontece).
 * 2. Supabase devolveu SUCESSO, mas com `identities` vazio — o sinal real
 *    que ele usa por design, pra não revelar diretamente quais e-mails já
 *    têm conta (anti-enumeração).
 */
export function isEmailAlreadyRegistered(
  error: { status?: number; message?: string } | null | undefined,
  user: { identities?: unknown[] | null } | null | undefined
): boolean {
  if (error) {
    return error.status === 422 || /already.*registered/i.test(error.message ?? "");
  }
  return Boolean(user?.identities && user.identities.length === 0);
}

export async function signUp(input: SignupInput, options: SignupOptions = {}): Promise<SignupResult> {
  const ip = options.ip ?? "unknown";

  // Rate limit primeiro (barato, em memória) — antes de gastar chamada de
  // rede com CAPTCHA ou Supabase.
  const rl = await checkFixedWindowLimit(`signup:${ip}`, SIGNUP_MAX_PER_HOUR, SIGNUP_WINDOW_MS);
  if (!rl.allowed) {
    throw new ServiceError(429, `Muitas contas criadas a partir deste endereço. Tente novamente em ${Math.ceil(rl.retryAfterSeconds / 60)} minuto(s).`);
  }

  const captcha = await verifyCaptcha(options.captchaToken, ip);
  if (!captcha.passed) {
    throw new ServiceError(400, "Verificação de segurança falhou. Recarregue a página e tente de novo.");
  }

  const validation = validateSignupInput(input);
  if (!validation.valid) {
    throw new ServiceError(400, validation.errors.join(" "));
  }

  const publicClient = getSupabasePublic();
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();

  const { data, error } = await publicClient.auth.signUp({
    email,
    password: input.password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
    },
  });

  if (error) {
    if (isEmailAlreadyRegistered(error, null)) {
      throw new ServiceError(409, "Já existe uma conta com esse e-mail. Que tal recuperar sua senha?", "email_already_exists");
    }
    throw new ServiceError(500, "Não foi possível criar o usuário. Tente novamente em instantes.");
  }
  if (!data?.user) {
    throw new ServiceError(500, "Falha inesperada ao criar o usuário.");
  }

  // BUG REAL CORRIGIDO (24/08/2026): por design do próprio Supabase (evitar
  // que alguém descubra quais e-mails já têm conta testando o cadastro),
  // signUp() NÃO devolve `error` quando o e-mail já existe e já está
  // confirmado — ele devolve sucesso normalmente, só que com
  // `data.user.identities` como um array VAZIO. Sem checar isso, o app
  // achava que tinha criado um usuário novo (e mandava "confira seu
  // e-mail"), quando na verdade não criou nada e não mandou e-mail
  // nenhum — abrindo espaço pra confusão e pra tentativa de duplicar
  // conta. Ver https://github.com/orgs/supabase/discussions/16770 (esse
  // comportamento é documentado pela própria comunidade do Supabase,
  // não uma mudança recente).
  //
  // Limitação conhecida (também documentada pela comunidade): esse sinal
  // só funciona para e-mails já CONFIRMADOS. Se alguém começou um cadastro
  // antes e nunca confirmou, o Supabase deixa cadastrar de novo com o
  // mesmo e-mail (reenviando a confirmação) — o que é um comportamento
  // aceitável (a conta anterior nunca foi finalizada de verdade).
  if (isEmailAlreadyRegistered(null, data.user)) {
    throw new ServiceError(409, "Já existe uma conta com esse e-mail. Que tal recuperar sua senha?", "email_already_exists");
  }

  // O trigger on_auth_user_created (ver sql/001_schema.sql) já cria a linha
  // em profiles com plan='free' automaticamente neste ponto.
  //
  // Se "Confirm email" estiver LIGADO no projeto (o correto), data.session
  // vem nulo aqui — o usuário só consegue logar depois de clicar no link
  // que acabou de receber por e-mail. Se estiver desligado, o Supabase já
  // devolve uma sessão; tratamos os dois casos.
  return { needsEmailConfirmation: !data.session, email };
}

export type LoginOutcome =
  | { needsTwoFactor: false; result: AuthResult }
  | { needsTwoFactor: true; pendingToken: string };

export async function login(input: LoginInput): Promise<LoginOutcome> {
  const validation = validateLoginInput(input);
  if (!validation.valid) {
    throw new ServiceError(400, validation.errors.join(" "));
  }

  const email = input.email.trim().toLowerCase();

  // Mesmo rate limiting do mockAuthService.ts — antes até de gastar uma
  // chamada de rede com o Supabase, já corta tentativas em excesso.
  const rl = await checkRateLimit(email);
  if (!rl.allowed) {
    throw new ServiceError(429, `Muitas tentativas de login. Tente novamente em ${rl.retryAfterSeconds} segundos.`);
  }

  const publicClient = getSupabasePublic();
  const { data, error } = await publicClient.auth.signInWithPassword({ email, password: input.password });

  if (error || !data.session || !data.user) {
    await recordFailure(email);
    // Caso especial: e-mail ainda não confirmado. Isso NÃO é uma
    // informação sensível (o próprio usuário sabe que acabou de se
    // cadastrar), então aqui vale dar uma mensagem específica — diferente
    // da mensagem genérica de credenciais erradas, que continua genérica
    // de propósito (seção 11.1 do documento de planejamento).
    const notConfirmed = /email not confirmed/i.test(error?.message ?? "");
    if (notConfirmed) {
      throw new ServiceError(403, "Confirme seu e-mail antes de entrar — verifique sua caixa de entrada (e o spam).");
    }
    throw new ServiceError(401, "E-mail ou senha inválidos.");
  }

  await recordSuccess(email);

  const adminClient = getSupabaseAdmin();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("display_name, plan, totp_enabled")
    .eq("id", data.user.id)
    .single();

  const authResult: AuthResult = {
    userId: data.user.id,
    email: data.user.email ?? email,
    displayName: profile?.display_name ?? email.split("@")[0],
    plan: (profile?.plan as Plan) ?? "free",
  };

  // Senha certa, mas se o usuário tem 2FA ligado, a sessão de verdade só é
  // criada depois de confirmar o código — ver verifyTwoFactorLogin() logo
  // abaixo. Aqui só criamos um estado temporário (5 min), sem sessão real.
  if (profile?.totp_enabled) {
    const pendingToken = await createPendingTwoFactor(authResult);
    return { needsTwoFactor: true, pendingToken };
  }

  return { needsTwoFactor: false, result: authResult };
}

/**
 * Segunda etapa do login quando 2FA está ativo — chamada depois que o
 * usuário digita o código do app autenticador (ou um código de
 * recuperação, se perdeu o dispositivo).
 */
export async function verifyTwoFactorLogin(pendingToken: string, code: string): Promise<AuthResult> {
  const pending = await getPendingTwoFactor(pendingToken);
  if (!pending) {
    throw new ServiceError(401, "Sessão de verificação expirada. Faça login de novo.");
  }

  const adminClient = getSupabaseAdmin();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("totp_secret, totp_recovery_codes")
    .eq("id", pending.userId)
    .single();

  if (!profile?.totp_secret) {
    // Estado inconsistente (2FA foi desativado bem no meio do login) —
    // não faz sentido travar o usuário por causa disso, deixa passar.
    await destroyPendingTwoFactor(pendingToken);
    return pending;
  }

  if (verifyTotpCode(profile.totp_secret, code)) {
    await destroyPendingTwoFactor(pendingToken);
    return pending;
  }

  // Não bateu como código do app — tenta como código de recuperação
  // (uso único; cada um só funciona uma vez).
  const recoveryCodes: string[] = profile.totp_recovery_codes ?? [];
  const normalizedInput = code.trim().toUpperCase();
  const matchIndex = recoveryCodes.findIndex((hashed) => verifyPassword(normalizedInput, hashed));

  if (matchIndex !== -1) {
    const remaining = recoveryCodes.filter((_, i) => i !== matchIndex);
    await adminClient.from("profiles").update({ totp_recovery_codes: remaining }).eq("id", pending.userId);
    await destroyPendingTwoFactor(pendingToken);
    return pending;
  }

  throw new ServiceError(401, "Código inválido.");
}

/**
 * Chamada pela página de callback (pages/auth/callback.tsx) depois que o
 * usuário clica no link do e-mail de confirmação. O Supabase já validou o
 * token e devolveu um access_token/refresh_token na URL — aqui a gente só
 * confirma que esses tokens são válidos e busca os dados do perfil, para
 * então criar a NOSSA sessão (cookie, lib/session.ts) — a mesma peça que
 * já é usada por login/signup.
 */
export async function confirmEmailCallback(accessToken: string): Promise<AuthResult> {
  const publicClient = getSupabasePublic();
  const { data, error } = await publicClient.auth.getUser(accessToken);

  if (error || !data?.user) {
    throw new ServiceError(401, "Link de confirmação inválido ou expirado.");
  }

  const adminClient = getSupabaseAdmin();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("display_name, plan")
    .eq("id", data.user.id)
    .single();

  return {
    userId: data.user.id,
    email: data.user.email ?? "",
    displayName: profile?.display_name ?? (data.user.email ?? "").split("@")[0],
    plan: (profile?.plan as Plan) ?? "free",
  };
}

/**
 * Dispara o e-mail de recuperação de senha. Devolve sempre sucesso,
 * independente de o e-mail existir ou não na base — mesma lógica de
 * "mensagem genérica" da seção 11.1 do documento de planejamento: se
 * respondêssemos diferente para "e-mail existe" vs. "e-mail não existe",
 * qualquer um poderia usar este formulário para descobrir quais e-mails
 * têm conta no produto.
 */
export async function requestPasswordReset(email: string, options: SignupOptions = {}): Promise<void> {
  const ip = options.ip ?? "unknown";
  const rl = await checkFixedWindowLimit(`reset:${ip}`, RESET_MAX_PER_HOUR, RESET_WINDOW_MS);
  if (!rl.allowed) {
    // Mesmo aqui limitado, a resposta pro usuário continua neutra (ver
    // pages/api/auth/forgot-password.ts) — só registramos e paramos aqui.
    return;
  }

  const captcha = await verifyCaptcha(options.captchaToken, ip);
  if (!captcha.passed) return;

  const emailCheck = email?.trim().toLowerCase();
  if (!emailCheck) return;

  const publicClient = getSupabasePublic();
  await publicClient.auth.resetPasswordForEmail(emailCheck, {
    redirectTo: `${getSiteUrl()}/auth/reset-password`,
  });
  // Erro (se houver) é ignorado de propósito — não muda a resposta dada
  // ao usuário, pelo mesmo motivo do comentário acima.
}

/**
 * Troca a senha depois que o usuário clica no link de recuperação e
 * escolhe uma senha nova. accessToken vem do hash da URL de retorno
 * (pages/auth/reset-password.tsx), do mesmo jeito que no callback de
 * confirmação de e-mail.
 */
export async function resetPassword(accessToken: string, newPassword: string): Promise<void> {
  const passwordCheck = validatePassword(newPassword);
  if (!passwordCheck.valid) {
    throw new ServiceError(400, passwordCheck.errors.join(" "));
  }

  const publicClient = getSupabasePublic();
  const { data, error } = await publicClient.auth.getUser(accessToken);
  if (error || !data?.user) {
    throw new ServiceError(401, "Link de recuperação inválido ou expirado. Peça um novo.");
  }

  const adminClient = getSupabaseAdmin();
  const { error: updateError } = await adminClient.auth.admin.updateUserById(data.user.id, {
    password: newPassword,
  });
  if (updateError) {
    throw new ServiceError(500, "Não foi possível trocar a senha. Tente novamente.");
  }

  // Derruba qualquer sessão que já estivesse ativa (a do próprio usuário
  // incluída) — ver comentário completo em lib/session.ts::destroyAllUserSessions.
  // Isso não falha a troca de senha em si se der erro (a senha já foi
  // trocada com sucesso no passo acima, que é o que mais importa) — só
  // fica registrado no log para investigar depois.
  try {
    await destroyAllUserSessions(data.user.id);
  } catch (err) {
    console.error("Falha ao derrubar sessões após troca de senha:", err);
  }
}

/**
 * MOCK de upgrade de plano — ainda não é uma integração de pagamento real
 * (ver aviso completo em pages/api/billing/upgrade.ts). A diferença para
 * a versão em mockAuthService.ts é só onde o plano é gravado: aqui já é
 * direto na tabela `profiles` do Supabase, então o upgrade sobrevive a
 * reinícios do servidor e é a mesma fonte de verdade que o restante do
 * produto usa.
 */
export async function mockUpgradeToPaid(userId: string): Promise<AuthResult> {
  const adminClient = getSupabaseAdmin();
  const { data, error } = await adminClient
    .from("profiles")
    .update({ plan: "paid" })
    .eq("id", userId)
    .select("id, display_name, plan")
    .single();

  if (error || !data) {
    throw new ServiceError(404, "Usuário não encontrado.");
  }

  const { data: userData } = await adminClient.auth.admin.getUserById(userId);

  return {
    userId: data.id,
    email: userData?.user?.email ?? "",
    displayName: data.display_name,
    plan: data.plan as Plan,
  };
}

// ---------------------------------------------------------------------------
// 2FA (TOTP) — matrícula, confirmação e desativação. Ver lib/totp.ts para o
// algoritmo em si (implementação própria, testada contra a RFC 6238).
// ---------------------------------------------------------------------------

export interface TotpEnrollResult {
  secret: string;
  otpauthUri: string;
}

/**
 * Início da matrícula: gera um segredo novo e guarda como "pendente" — só
 * vira o segredo de verdade (totp_secret) depois que o usuário provar que
 * configurou certo, digitando um código válido em confirmTotp().
 */
export async function enrollTotp(userId: string, email: string): Promise<TotpEnrollResult> {
  const secret = generateTotpSecret();
  const adminClient = getSupabaseAdmin();
  const { error } = await adminClient.from("profiles").update({ totp_secret_pending: secret }).eq("id", userId);
  if (error) {
    throw new ServiceError(500, "Não foi possível iniciar a configuração do 2FA.");
  }
  return { secret, otpauthUri: getTotpUri(secret, email) };
}

export interface TotpConfirmResult {
  /** Só aparecem UMA vez, aqui — depois disso só existem como hash no banco. */
  recoveryCodes: string[];
}

export async function confirmTotp(userId: string, code: string): Promise<TotpConfirmResult> {
  const adminClient = getSupabaseAdmin();
  const { data: profile, error } = await adminClient
    .from("profiles")
    .select("totp_secret_pending")
    .eq("id", userId)
    .single();

  if (error || !profile?.totp_secret_pending) {
    throw new ServiceError(400, "Nenhuma configuração de 2FA pendente. Comece de novo.");
  }

  if (!verifyTotpCode(profile.totp_secret_pending, code)) {
    throw new ServiceError(401, "Código inválido. Confira o horário do seu celular e tente de novo.");
  }

  const recoveryCodes = generateRecoveryCodes(10);
  const hashedRecoveryCodes = recoveryCodes.map((c) => hashPassword(c));

  const { error: updateError } = await adminClient
    .from("profiles")
    .update({
      totp_secret: profile.totp_secret_pending,
      totp_secret_pending: null,
      totp_enabled: true,
      totp_recovery_codes: hashedRecoveryCodes,
    })
    .eq("id", userId);

  if (updateError) {
    throw new ServiceError(500, "Não foi possível ativar o 2FA.");
  }

  return { recoveryCodes };
}

/** Desativa o 2FA — exige a senha atual, por ser uma ação sensível (reduz
 * a segurança da conta). */
export async function disableTotp(userId: string, password: string): Promise<void> {
  const adminClient = getSupabaseAdmin();
  const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(userId);
  if (userError || !userData?.user?.email) {
    throw new ServiceError(404, "Usuário não encontrado.");
  }

  const publicClient = getSupabasePublic();
  const { error: authError } = await publicClient.auth.signInWithPassword({
    email: userData.user.email,
    password,
  });
  if (authError) {
    throw new ServiceError(401, "Senha incorreta.");
  }

  const { error } = await adminClient
    .from("profiles")
    .update({ totp_secret: null, totp_secret_pending: null, totp_enabled: false, totp_recovery_codes: null })
    .eq("id", userId);
  if (error) {
    throw new ServiceError(500, "Não foi possível desativar o 2FA.");
  }
}

// ---------------------------------------------------------------------------
// Exclusão de conta (self-service, LGPD Art. 18 — direito de eliminação)
// ---------------------------------------------------------------------------

/**
 * Exclui a conta permanentemente. Exige a senha atual (reautenticação) por
 * ser uma ação irreversível — evita que uma sessão sequestrada (ex.: um
 * computador destravado) seja suficiente para apagar a conta de alguém
 * sem a senha.
 *
 * O cascade do banco (sql/001_schema.sql e 002_match_data_schema.sql) já
 * apaga profiles, partidas, trilha_elo, plano_treino e progresso_historico
 * sozinho quando o usuário do Supabase Auth é removido — não precisamos
 * apagar tabela por tabela na mão. `security_events` mantém o registro
 * (com user_id virando null), de propósito, para fins de auditoria.
 */
export async function deleteAccount(userId: string, password: string): Promise<void> {
  const adminClient = getSupabaseAdmin();
  const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(userId);
  if (userError || !userData?.user?.email) {
    throw new ServiceError(404, "Usuário não encontrado.");
  }

  const publicClient = getSupabasePublic();
  const { error: authError } = await publicClient.auth.signInWithPassword({
    email: userData.user.email,
    password,
  });
  if (authError) {
    throw new ServiceError(401, "Senha incorreta.");
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
  if (deleteError) {
    throw new ServiceError(500, "Não foi possível excluir a conta. Tente novamente.");
  }

  await destroyAllUserSessions(userId);
}
