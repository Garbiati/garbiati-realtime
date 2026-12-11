FROM node:24-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client-17 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json tsconfig.json ./
COPY app/package.json app/package.json
COPY backend/package.json backend/package.json
RUN npm ci --no-audit --no-fund
COPY app app
COPY backend backend
COPY shared shared
COPY sql sql
COPY db.ts auth.ts server.ts setup.ts build.mjs ./
RUN npm run build && npm prune --omit=dev --no-audit --no-fund
ENV LISTEN_HOST=0.0.0.0
CMD ["sh","-c","node setup.ts && exec node server.ts"]
