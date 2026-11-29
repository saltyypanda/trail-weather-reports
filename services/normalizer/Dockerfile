# Container for services/normalizer. Built from the repo root so workspace packages resolve.
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci && npm run build --workspace packages/shared --workspace packages/rit-clients --workspace services/normalizer
CMD ["node", "services/normalizer/dist/index.js"]
