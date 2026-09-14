# Multi-stage Dockerfile for Astro SSR application
# Stage 1: Builder - install dependencies and build the application
FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Install all dependencies (including devDependencies needed for build)
RUN npm ci && npm cache clean --force

# Copy source code
COPY . .

# The hosts the app will be served from. Astro bakes these into the build and
# rejects same-origin checks against any other host, so this has to be known
# here rather than at runtime. The default in astro.config.mjs covers the
# current deployment; override it per environment if the domain changes.
ARG ALLOWED_HOSTS
ENV ALLOWED_HOSTS=$ALLOWED_HOSTS

# Build the application
RUN npm run build

# Compile the schema-sync script; the runner has no TypeScript toolchain.
RUN npx esbuild scripts/pb-sync.ts \
      --bundle --platform=node --format=esm --packages=external \
      --outfile=dist-scripts/pb-sync.js

# Stage 2: Runner - minimal production image
FROM node:20-alpine AS runner
WORKDIR /app

# Set environment
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 astro

# Copy only necessary files from builder
COPY --from=builder --chown=astro:nodejs /app/dist ./dist
COPY --from=builder --chown=astro:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=astro:nodejs /app/package.json ./package.json
COPY --from=builder --chown=astro:nodejs /app/dist-scripts ./scripts
COPY --from=builder --chown=astro:nodejs /app/pocketbase/schema.json ./pocketbase/schema.json
COPY --chown=astro:nodejs docker-entrypoint.sh ./docker-entrypoint.sh

# Switch to non-root user
USER astro

# Expose port
EXPOSE 4321

# Health check - check root path
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://0.0.0.0:4321/', (r) => r.statusCode === 200 || r.statusCode === 307 ? process.exit(0) : process.exit(1))"

# Sync the PocketBase schema, then start the server
CMD ["./docker-entrypoint.sh"]
