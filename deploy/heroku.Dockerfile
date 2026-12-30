# Backend image for Heroku. Build it from the repo root; deploy/heroku.sh does that.
#   --target web      the API server
#   --target release  migrations and Corsair setup, which Heroku runs before each release goes live
FROM node:24-slim AS build
WORKDIR /repo
RUN npm install -g pnpm@9.0.0 && pnpm config set store-dir /pnpm-store
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store pnpm install --frozen-lockfile --filter "@repo/api..."
RUN pnpm --filter @repo/api build
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store pnpm --filter @repo/api deploy --prod /out

FROM node:24-slim AS web
ENV NODE_ENV=production
# Leaves room for buffers in a 512 MB dyno.
ENV NODE_OPTIONS=--max-old-space-size=384
WORKDIR /app/apps/api
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
COPY apps/api/package.json apps/api/migrate.mjs apps/api/eng.traineddata ./
COPY packages/database/drizzle /app/packages/database/drizzle
CMD ["node", "dist/index.js"]

FROM web AS release
CMD ["sh", "-c", "node migrate.mjs && node dist/scripts/corsair-setup.js"]
