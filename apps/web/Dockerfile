# Web front-end dev container (Vite). Built from the repo root.
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci && npm run build --workspace packages/shared
CMD ["npm", "run", "dev", "--workspace", "apps/web"]
