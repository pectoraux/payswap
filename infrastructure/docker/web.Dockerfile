# PaySwap Web Dockerfile
#
# In Milestone 1, the web frontend and API are the same Next.js app.
# This Dockerfile mirrors api.Dockerfile. In future milestones, the web app
# (customer dashboard) and API (backend services) will diverge into separate
# packages and this file will build only the frontend.

FROM oven/bun:1.1-alpine AS builder

WORKDIR /app

COPY package.json bun.lock ./
COPY prisma ./prisma

RUN bun install --frozen-lockfile

COPY . .
RUN bun run db:generate
RUN bun run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

USER nextjs
EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
