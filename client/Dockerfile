FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --fetch-retries=1 --fetch-timeout=90000 \
    && chown node:node /app

FROM dependencies AS development
COPY --chown=node:node . .
USER node
ENV NODE_ENV=development HOSTNAME=0.0.0.0 PORT=3000 API_ORIGIN=http://api:8000
EXPOSE 3000
CMD ["sh", "-c", "exec node node_modules/next/dist/bin/next dev --hostname 0.0.0.0"]

FROM development AS build
ARG API_ORIGIN=http://api:8000
ENV API_ORIGIN=${API_ORIGIN}
ENV NODE_ENV=production
RUN npm run build

FROM development AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next ./.next
CMD ["sh", "-c", "exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0"]
