# Web front-end dev container (Vite). Built from the repo root.
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci
CMD ["npm", "run", "dev", "--workspace", "apps/web"]
