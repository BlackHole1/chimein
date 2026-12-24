import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";

export default defineConfig(({ command }) => ({
  // Relative, so the page also works when the Worker sits behind a path prefix.
  base: command === "serve" ? "/admin/" : "./",
  plugins: [tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    // Mostly React and Base UI, loaded by one person: the owner of the site.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      onwarn(warning, warn) {
        // Every component carries "use client", which means nothing in a page without a server.
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") {
          warn(warning);
        }
      },
    },
  },
  server: {
    // The page comes from here, its data from `vp run dev`.
    proxy: { "^/admin/(comments|config|report|stats)": "http://127.0.0.1:8787" },
  },
  test: {
    environment: "happy-dom",
    environmentOptions: { happyDOM: { url: "https://comments.example.com/admin/" } },
  },
}));
