# Container for services/api. Built from the repo root so workspace packages resolve.
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci && npm run build --workspace packages/shared --workspace packages/rit-clients --workspace services/api
CMD ["node", "services/api/dist/index.js"]
