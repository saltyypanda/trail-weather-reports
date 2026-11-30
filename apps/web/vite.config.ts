// Vite config. Proxies /api/* to the API service. docker-compose sets API_PROXY_TARGET;
// outside Docker it defaults to localhost:3000.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:3000", rewrite: (p) => p.replace(/^\/api/, "") } } },
});
