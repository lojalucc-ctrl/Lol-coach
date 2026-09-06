/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV !== "production";

// Content-Security-Policy montada à parte por legibilidade. Precisa
// liberar explicitamente:
//   - fonts.googleapis.com / fonts.gstatic.com (Google Fonts, ver globals.css)
//   - challenges.cloudflare.com (widget de CAPTCHA Turnstile, script + iframe)
// 'unsafe-inline' em script-src/style-src é uma concessão pragmática: o
// Next.js e o Tailwind usam estilos/scripts inline; uma versão mais
// restrita exigiria nonces por requisição — deixado como possível
// melhoria futura, não bloqueante para o MVP.
//
// EM DESENVOLVIMENTO (`npm run dev`), o Next.js precisa de 'unsafe-eval'
// em script-src (o Fast Refresh usa eval() internamente para recarregar só
// o que mudou, sem recarregar a página inteira) e de uma conexão
// WebSocket liberada em connect-src (é assim que o navegador escuta "algo
// mudou, recarrega"). Nenhuma dessas duas coisas roda no build de
// produção — por isso elas só entram no CSP quando isDev é verdadeiro,
// mantendo a política de produção mais estrita.
const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https:",
  `connect-src 'self' https://challenges.cloudflare.com${isDev ? " ws://localhost:* http://localhost:*" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  // HSTS: a Vercel já força HTTPS na borda, mas este header ainda vale —
  // ele instrui o NAVEGADOR a nunca tentar HTTP de novo neste domínio,
  // mesmo que alguém digite http:// manualmente uma vez.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Redundante com frame-ancestors do CSP, mas mantido para navegadores
  // mais antigos que não suportam a diretiva de CSP.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  reactStrictMode: true,
  // "standalone" gera um build enxuto (só o necessário para rodar) dentro
  // de .next/standalone — é o que o Dockerfile de produção usa, seguindo
  // o padrão oficial do Next.js para containers.
  output: "standalone",

  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

module.exports = nextConfig;
