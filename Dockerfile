FROM node:22-bookworm-slim
# PostgreSQL runs inside the container as a cache; the permanent data lives in remote storage.
RUN apt-get update && apt-get install -y --no-install-recommends postgresql ca-certificates curl unzip && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# Pre-unpack the browser Android runtime so cold starts never have to download it.
RUN curl -fsSL https://github.com/Aditya1404Sal/wasmdroid/releases/download/v0.0.1/wasmdroid-page.zip -o /tmp/wasmdroid-page.zip \
  && unzip -q /tmp/wasmdroid-page.zip -d /app/wasmdroid-page \
  && rm /tmp/wasmdroid-page.zip
COPY . .
# The admin panel is published separately and is not part of the public site.
RUN rm -rf public/yonetim \
  && DATABASE_URL=postgresql://build@127.0.0.1:5432/build NEXT_TELEMETRY_DISABLED=1 npm run build \
  && mkdir -p .data .next/cache && chown -R node:node .data .next wasmdroid-page
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
USER node
CMD ["sh", "start.sh"]
