/**
 * Extrai informações da requisição HTTP (IP, user-agent) — usado tanto
 * pelo rate limiting quanto pelos logs de segurança (lib/securityLog.ts).
 *
 * Em produção na Vercel, o cabeçalho x-forwarded-for já vem preenchido
 * corretamente pelo proxy deles. Em desenvolvimento local, cai no IP do
 * socket (normalmente 127.0.0.1 ou ::1).
 */
import type { IncomingMessage } from "http";

export function getClientIp(req: IncomingMessage & { headers: any; socket?: any }): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0];
  }
  return req.socket?.remoteAddress || "unknown";
}

export function getUserAgent(req: IncomingMessage & { headers: any }): string {
  const ua = req.headers?.["user-agent"];
  return typeof ua === "string" ? ua : "unknown";
}
