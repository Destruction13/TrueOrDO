FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY server/prisma/schema.prisma server/prisma/schema.prisma
RUN npm ci --workspace server --include-workspace-root --include=dev --no-audit --no-fund

COPY server/src server/src
COPY server/data server/data
COPY server/prisma/schema.prisma server/prisma/schema.prisma
COPY server/prisma/seed.js server/prisma/seed.js
COPY server/prisma/migrations server/prisma/migrations
COPY client/dist client/dist
RUN mkdir -p /data /app/server/uploads/avatars /app/docs/plan \
    && chown -R node:node /data /app/server/uploads /app/docs

ENV NODE_ENV=production PORT=3001 DATABASE_URL=file:/data/site.db
WORKDIR /app/server
USER node
EXPOSE 3001
CMD ["node", "src/index.js"]
