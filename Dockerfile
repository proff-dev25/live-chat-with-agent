FROM node:22.22-slim@sha256:9f6d5975c7dca860947d3915877f85607946403fc55349f39b4bc3688448bb6e AS deps

RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

RUN corepack enable
# WORKDIR /app

COPY pnpm-lock.yaml package.json package-lock.json ./

RUN set -e && \
    if ! pnpm install --frozen-lockfile; then \
        echo "Initial install failed. Approving builds..."; \
        pnpm approve-builds @prisma/client @prisma/engines esbuild prisma sharp unrs-resolver; \
        if ! pnpm install --frozen-lockfile; then \
            echo "Fallback install also failed. Exiting with code 1."; \
            exit 1; \
        fi; \
    fi && \
    echo "pnpm install handled successfully"


# Stage 2: db_init
FROM deps AS db_init

WORKDIR /app

COPY prisma.config.ts prisma/schema.prisma ./prisma/
RUN npx prisma -v
RUN npx prisma generate

# Stage 3: publish
FROM db_init AS publish

WORKDIR /app

COPY . .

# Generate Prisma client again (safe to repeat)
RUN npx prisma generate

# Build Next.js app
RUN npm run build

# Run migrations at container startup, not during build
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]



# Stage 3: publish
FROM db_init AS run_dev

WORKDIR /app

COPY . .

# Generate Prisma client again (safe to repeat)
RUN npx prisma generate


# Run migrations at container startup, not during build
CMD ["sh", "-c", "npx prisma migrate && npm run dev"]

