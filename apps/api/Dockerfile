FROM node:24-slim AS builder

# The Prisma CLI detects libssl at generate/migrate time; slim omits it.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm@9.15.9

# Copy root configurations (workspace setup). The lockfile pins the exact
# dependency versions that were tested; without it every image build resolves
# fresh versions.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./

# Copy API package
COPY apps/api/package.json ./apps/api/

# Install dependencies
RUN pnpm install --filter @blue-box/api

# Copy API source code
COPY apps/api/ ./apps/api/

# Generate Prisma Client
RUN cd apps/api && npx prisma generate

# Build API
RUN cd apps/api && pnpm run build

# Production image
FROM node:24-slim

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN npm install -g pnpm@9.15.9

# Copy only production dependencies and built files
COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/prisma.config.ts ./apps/api/

WORKDIR /app/apps/api

# Expose port
EXPOSE 3000

# Apply pending migrations, then start. migrate deploy only runs committed
# migrations and takes an advisory lock, so concurrent starts are safe.
CMD ["sh", "-c", "npm run db:migrate:deploy && npm run start:prod"]
