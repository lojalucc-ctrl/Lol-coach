/**
 * Cliente Redis (Upstash) — armazena sessão e rate limiting, que são
 * dados efêmeros e de vida curta. Antes disso vivia em memória do
 * processo (com o truque do `global`), o que funcionava bem em um
 * servidor único (Docker/dev), mas não funciona de verdade num ambiente
 * serverless como a Vercel: cada requisição pode cair numa instância
 * diferente, sem memória compartilhada nenhuma — o que fazia sessão e
 * rate limit se comportarem de um jeito imprevisível em produção.
 *
 * Usa o SDK oficial `@upstash/redis`, que fala HTTP/REST (não precisa de
 * conexão TCP persistente, que ambiente serverless não sustenta bem) —
 * é o motivo de escolher o Upstash em vez de um Redis tradicional.
 */
import { Redis } from "@upstash/redis";

let cachedClient: Redis | null = null;

export function getRedis(): Redis {
  if (cachedClient) return cachedClient;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error(
      "UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN precisam estar definidos nas variáveis de ambiente do servidor."
    );
  }

  cachedClient = new Redis({ url, token });
  return cachedClient;
}
