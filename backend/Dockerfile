# ---- Stage 1: all dependencies (dev included), used for tests ----
FROM node:22-alpine AS dev
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
USER node
CMD ["npm", "test"]

# ---- Stage 2: production dependencies only ----
FROM node:22-alpine AS prod-deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY prisma ./prisma
RUN npx prisma generate

# ---- Stage 3: small production image (default target) ----
FROM node:22-alpine AS production
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package*.json ./
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node src ./src
# Run as the unprivileged "node" user, never as root
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1
# Apply pending DB migrations, then start the API
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
