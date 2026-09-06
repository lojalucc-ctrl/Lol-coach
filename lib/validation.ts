/**
 * Validação de cadastro — e-mail e senha.
 *
 * Regras baseadas em NIST SP 800-63B-4 e OWASP Authentication Cheat Sheet
 * (ver seção 11.1 do documento de planejamento):
 *   - Prioriza comprimento em vez de complexidade (sem exigir maiúscula,
 *     número ou símbolo obrigatórios — essas regras geram padrões
 *     previsíveis sem ganho real de segurança).
 *   - Mínimo de 10 caracteres (acima do piso absoluto de 8 do NIST).
 *   - Bloqueio de senhas extremamente comuns como primeira barreira.
 *
 * Este módulo é puro (sem I/O, sem dependência de framework ou banco de
 * dados) de propósito: tanto a API de cadastro quanto uma futura tela de
 * login/cadastro no frontend podem importar exatamente a mesma lógica,
 * garantindo que a validação nunca diverge entre client e server.
 */

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254; // limite prático do padrão de e-mail (RFC 5321)

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

// Lista mínima de senhas extremamente comuns, só como primeira barreira.
// Isso NÃO substitui uma checagem completa contra vazamentos reais (ex.:
// Have I Been Pwned via k-anonimato, que verifica a senha sem enviá-la
// inteira para o serviço externo) — essa integração fica registrada como
// item de uma fase seguinte no documento de planejamento (seção 11.1).
const COMMON_PASSWORDS = new Set<string>([
  "12345678", "123456789", "1234567890", "password", "password1",
  "qwertyuiop", "11111111", "123123123", "senha1234", "abcdefghij",
  "iloveyou1", "letmein123", "welcome123", "admin1234",
]);

export function validateEmail(email: string | undefined | null): ValidationResult {
  const errors: string[] = [];
  const trimmed = (email ?? "").trim();

  if (!trimmed) {
    errors.push("E-mail é obrigatório.");
  } else {
    if (trimmed.length > MAX_EMAIL_LENGTH) {
      errors.push("E-mail muito longo.");
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      errors.push("Formato de e-mail inválido.");
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validatePassword(password: string | undefined | null): ValidationResult {
  const errors: string[] = [];
  const value = password ?? "";

  if (!value) {
    errors.push("Senha é obrigatória.");
    return { valid: false, errors };
  }

  if (value.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  }
  if (value.length > PASSWORD_MAX_LENGTH) {
    errors.push(`Senha excede o tamanho máximo permitido (${PASSWORD_MAX_LENGTH} caracteres).`);
  }
  if (COMMON_PASSWORDS.has(value.toLowerCase())) {
    errors.push("Essa senha está numa lista de senhas muito comuns — escolha outra.");
  }

  return { valid: errors.length === 0, errors };
}

export interface SignupInput {
  displayName: string;
  email: string;
  password: string;
}

export function validateSignupInput(input: SignupInput): ValidationResult {
  const errors: string[] = [];
  const name = (input.displayName ?? "").trim();

  if (name.length < 2) {
    errors.push("Nome de exibição precisa ter pelo menos 2 caracteres.");
  }
  if (name.length > 60) {
    errors.push("Nome de exibição muito longo (máximo 60 caracteres).");
  }

  const emailResult = validateEmail(input.email);
  const passwordResult = validatePassword(input.password);

  errors.push(...emailResult.errors, ...passwordResult.errors);
  return { valid: errors.length === 0, errors };
}

export interface LoginInput {
  email: string;
  password: string;
}

export function validateLoginInput(input: LoginInput): ValidationResult {
  const errors: string[] = [];
  const emailResult = validateEmail(input.email);
  errors.push(...emailResult.errors);
  if (!input.password) {
    errors.push("Senha é obrigatória.");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validação do onboarding — ver PROJECT_LOG.md ("ONBOARDING - DEFINICAO
 * PERGUNTA POR PERGUNTA") para o histórico das 4 perguntas.
 */

const VALID_ROLES = new Set(["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"]);
export const VALID_TIERS = [
  "IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM",
  "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER",
];

export interface RiotIdInput {
  gameName: string;
  tagLine: string;
  platform: string;
}

export function validateRiotIdInput(input: RiotIdInput): ValidationResult {
  const errors: string[] = [];
  const gameName = (input.gameName ?? "").trim();
  const tagLine = (input.tagLine ?? "").trim();

  if (!gameName) {
    errors.push("Informe seu nome de invocador (Riot ID).");
  } else if (gameName.length > 16) {
    errors.push("Nome de invocador muito longo.");
  }

  if (!tagLine) {
    errors.push("Informe sua tag (depois do #).");
  } else if (tagLine.length > 10) {
    errors.push("Tag muito longa.");
  }

  if (!input.platform) {
    errors.push("Selecione sua região/servidor.");
  }

  return { valid: errors.length === 0, errors };
}

export interface OnboardingProfileInput {
  mainRole: string;
  eloObjetivo: string;
  tempoDisponivelMinSemana: number;
}

// Limites de bom senso para o tempo semanal informado — abaixo disso não dá
// para treinar nada de forma estruturada, acima disso é quase certo que o
// número foi digitado errado (ex.: confundiu minutos com horas).
const TEMPO_MIN_MIN_SEMANA = 30; // 30 minutos/semana
const TEMPO_MAX_MIN_SEMANA = 4200; // 70 horas/semana

export function validateOnboardingProfileInput(input: OnboardingProfileInput): ValidationResult {
  const errors: string[] = [];

  if (!VALID_ROLES.has(input.mainRole)) {
    errors.push("Selecione uma rota principal válida.");
  }
  if (!VALID_TIERS.includes(input.eloObjetivo)) {
    errors.push("Selecione um objetivo de elo válido.");
  }

  const tempo = Number(input.tempoDisponivelMinSemana);
  if (!Number.isFinite(tempo)) {
    errors.push("Informe quanto tempo você tem disponível para treinar.");
  } else if (tempo < TEMPO_MIN_MIN_SEMANA || tempo > TEMPO_MAX_MIN_SEMANA) {
    errors.push("Tempo disponível fora do intervalo esperado (entre 30 minutos e 70 horas por semana).");
  }

  return { valid: errors.length === 0, errors };
}
