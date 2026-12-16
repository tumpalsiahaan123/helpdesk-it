# Phase 1 image (includes dev dependencies so tests can run inside the container).
# Phase 3 will turn this into a smaller multi-stage production image.
FROM node:22-alpine

# Prisma needs OpenSSL on Alpine
RUN apk add --no-cache openssl

WORKDIR /app

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY tests ./tests
COPY jest.config.js ./

RUN chown -R node:node /app
USER node

EXPOSE 3001
# Apply pending DB migrations, then start the API
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
