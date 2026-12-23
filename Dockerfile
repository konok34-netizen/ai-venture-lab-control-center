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
RUN npm install --omit=dev && npm cache clean --force
COPY --from=build /app/apps/core-api/dist ./dist
EXPOSE 3000
CMD ["npm","start"]
