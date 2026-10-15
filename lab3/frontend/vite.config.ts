import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { canonicalAppRoot } from "./server/canonicalAppRoot";

// Both dev and production use /app; /api is proxied, never copied into a VITE_* secret.
export default defineConfig({
  plugins: [
    {
      name: "canonical-app-root",
      configureServer(server) {
        server.middlewares.use(canonicalAppRoot);
      },
      configurePreviewServer(server) {
        server.middlewares.use(canonicalAppRoot);
      },
    },
    react(),
  ],
  base: "/app/",
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/@supabase/")) return "supabase";
        },
      },
    },
  },
});
