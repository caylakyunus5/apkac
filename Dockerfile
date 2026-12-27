FROM node:22-bookworm-slim
# PostgreSQL runs inside the container as a cache; the permanent data lives in remote storage.
RUN apt-get update && apt-get install -y --no-install-recommends postgresql ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The admin panel is published separately and is not part of the public site.
RUN rm -rf public/yonetim \
  && DATABASE_URL=postgresql://build@127.0.0.1:5432/build NEXT_TELEMETRY_DISABLED=1 npm run build \
  && mkdir -p .data .next/cache && chown -R node:node .data .next
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
USER node
CMD ["sh", "start.sh"]
