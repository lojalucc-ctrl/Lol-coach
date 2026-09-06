# syntax=docker/dockerfile:1
#
# Build de produção em 3 etapas (padrão recomendado pelo próprio Next.js
# para containers, usando output: "standalone" no next.config.js):
#   1) deps    — instala só as dependências (camada cacheável)
#   2) builder — copia o código e roda o build do Next.js
#   3) runner  — imagem final enxuta, só com o necessário para rodar
#
# Para desenvolvimento no dia a dia (hot reload), use o docker-compose.yml
# em vez deste Dockerfile — ele é para quando o projeto for para produção.

# ---------- 1) deps ----------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# ---------- 2) builder ----------
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Variáveis públicas precisam existir em tempo de build (o Next.js as
# embute no bundle do navegador). As variáveis secretas (service role, API
# key da Riot) NÃO entram aqui — só em tempo de execução, na etapa runner.
RUN npm run build

# ---------- 3) runner (imagem final) ----------
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
