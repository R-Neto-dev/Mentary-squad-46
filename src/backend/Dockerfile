FROM node:22-bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN SCARF_ANALYTICS=false npm ci --no-audit --no-fund --foreground-scripts
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]
