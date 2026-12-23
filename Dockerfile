# Build the Core API from the monorepo root.
FROM node:22-bookworm-slim AS build
WORKDIR /app/apps/core-api
COPY apps/core-api/package.json ./
RUN npm install
COPY apps/core-api/tsconfig.json ./
COPY apps/core-api/src ./src
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app/apps/core-api
COPY apps/core-api/package.json ./
RUN npm install --omit=dev && npm cache clean --force \
    && groupadd --system --gid 10001 mynti \
    && useradd --system --uid 10001 --gid mynti --home-dir /nonexistent --shell /usr/sbin/nologin mynti
COPY --from=build --chown=10001:10001 /app/apps/core-api/dist ./dist
USER 10001:10001
EXPOSE 3000
CMD ["node","dist/src/server.js"]
