# Backend image for Heroku, which builds it on every push to main. See heroku.yml.
# It stays at the repo root because Heroku only gives a build the Dockerfile's own folder.
FROM node:24-slim AS build
WORKDIR /repo
RUN npm install -g pnpm@9.0.0
COPY . .
RUN pnpm install --frozen-lockfile --filter "@repo/api..."
RUN pnpm --filter @repo/api build
RUN pnpm --filter @repo/api deploy --prod /out

FROM node:24-slim
ENV NODE_ENV=production
# Leaves room for buffers in a 512 MB dyno.
ENV NODE_OPTIONS=--max-old-space-size=384
WORKDIR /app/apps/api
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
COPY apps/api/package.json apps/api/migrate.mjs apps/api/eng.traineddata ./
COPY packages/database/drizzle /app/packages/database/drizzle
CMD ["node", "dist/index.js"]
