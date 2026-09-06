/**
 * TOTP — Time-based One-Time Password (RFC 6238, construído sobre o HOTP
 * da RFC 4226). É o mesmo algoritmo usado por Google Authenticator, Authy,
 * 1Password, etc. — qualquer um desses apps funciona com o segredo gerado
 * aqui, sem precisar de nenhum serviço/SDK de terceiro.
 *
 * Por que implementar isso na mão em vez de usar uma lib: é um algoritmo
 * público, curto, e 100% testável sem rede (HMAC-SHA1 + truncamento
 * dinâmico) — mesmo raciocínio de lib/passwordHash.ts (scrypt nativo do
 * Node em vez de depender de bcrypt via npm). `crypto.createHmac` já
 * resolve a parte criptográfica; o resto é matemática de RFC.
 */
import { createHmac, randomBytes } from "crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30; // janela padrão do TOTP
const DIGITS = 6;

// ---------------------------------------------------------------------------
// Base32 (RFC 4648) — Node não tem isso embutido (só base64/hex), e é o
// formato que todo app autenticador espera para o segredo.
// ---------------------------------------------------------------------------

export function base32Encode(buffer: Buffer): string {
  let bits = "";
  for (const byte of buffer) {
    bits += byte.toString(2).padStart(8, "0");
  }
  let output = "";
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    output += BASE32_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  }
  const remainder = bits.length % 5;
  if (remainder > 0) {
    const lastChunk = bits.slice(bits.length - remainder).padEnd(5, "0");
    output += BASE32_ALPHABET[parseInt(lastChunk, 2)];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = "";
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    bits += idx.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

// ---------------------------------------------------------------------------
// Geração do segredo e da URI para o app autenticador
// ---------------------------------------------------------------------------

/** Gera um segredo novo, aleatório — 20 bytes é o tamanho recomendado pela RFC. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * Monta a URI otpauth:// — o texto que normalmente vira um QR code. Como
 * este projeto não gera QR code (evita mandar o segredo para um serviço de
 * terceiro só para desenhar a imagem), o usuário digita esse segredo
 * manualmente no app autenticador — praticamente todo app aceita
 * "entrada manual" como alternativa ao escaneamento.
 */
export function getTotpUri(secret: string, email: string, issuer: string = "LoLCoach"): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// HOTP (RFC 4226) — o núcleo matemático do TOTP
// ---------------------------------------------------------------------------

function hotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const counterBuffer = Buffer.alloc(8);
  // RFC exige o contador como inteiro de 64 bits big-endian. JS não tem
  // inteiro de 64 bits nativo, mas o contador do TOTP nunca chega perto
  // de estourar 32 bits (levaria bilhões de anos), então os 4 bytes mais
  // significativos ficam sempre zero — sem perda de precisão na prática.
  counterBuffer.writeUInt32BE(0, 0);
  counterBuffer.writeUInt32BE(counter, 4);

  const hmac = createHmac("sha1", key).update(counterBuffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binaryCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binaryCode % 10 ** DIGITS).padStart(DIGITS, "0");
}

/** Gera o código atual (ou de um instante específico, útil para testes). */
export function generateTotpCode(secret: string, time: number = Date.now()): string {
  const counter = Math.floor(time / 1000 / STEP_SECONDS);
  return hotp(secret, counter);
}

/**
 * Verifica um código digitado pelo usuário, com tolerância de deriva de
 * relógio (window=1 aceita o passo anterior e o seguinte — cobre até ~30s
 * de diferença entre o relógio do celular e o do servidor, sem abrir
 * demais a janela de tentativa).
 */
export function verifyTotpCode(secret: string, code: string, time: number = Date.now(), window: number = 1): boolean {
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const counter = Math.floor(time / 1000 / STEP_SECONDS);
  for (let errorWindow = -window; errorWindow <= window; errorWindow++) {
    if (hotp(secret, counter + errorWindow) === cleanCode) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Códigos de recuperação (backup, caso o usuário perca o dispositivo)
// ---------------------------------------------------------------------------

/** Gera N códigos de recuperação no formato XXXX-XXXX (fácil de digitar/ler). */
export function generateRecoveryCodes(count: number = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(5).toString("hex").toUpperCase(); // 10 chars hex
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}
