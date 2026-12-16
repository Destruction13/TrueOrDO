import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/socket.io": { target: "http://localhost:3001", ws: true },
      "/api": "http://localhost:3001",
      "/uploads": "http://localhost:3001"
    }
  },
  // Все роуты обрабатываются через index.html (SPA fallback)
  appType: "spa"
});
