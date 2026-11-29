# Container for services/data-server. Built from the repo root so workspace packages resolve.
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci && npm run build --workspace packages/shared --workspace packages/rit-clients --workspace services/data-server
CMD ["node", "services/data-server/dist/index.js"]
