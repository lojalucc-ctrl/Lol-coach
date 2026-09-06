/**
 * Hash de senha usando scrypt — nativo do Node (`crypto`), sem precisar de
 * bcrypt/argon2 via npm. O scrypt é reconhecido pelo NIST/OWASP como função
 * adequada para hash de senha (é "memory-hard", dificulta ataques por GPU).
 *
 * Formato de armazenamento: "salt_hex:hash_hex" — o salt é único por
 * usuário (nunca reaproveitado), gerado com crypto.randomBytes.
 *
 * Nota: quando a persistência real (Supabase Auth) entrar, este módulo para
 * de ser necessário — o Supabase Auth já faz hashing por conta própria (ver
 * seção 11.2 do documento de planejamento). Este módulo existe só para a
 * fase de mock, para não guardar senha em texto puro nem aqui.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;

  const candidateHash = scryptSync(password, salt, KEY_LENGTH);
  const storedHash = Buffer.from(hashHex, "hex");

  // Comparação em tempo constante — evita vazar informação por diferença
  // de tempo de resposta (timing attack), mesmo sendo um detalhe pequeno.
  if (candidateHash.length !== storedHash.length) return false;
  return timingSafeEqual(candidateHash, storedHash);
}
