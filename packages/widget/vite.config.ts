import { defineConfig } from "vite-plus";

export default defineConfig({
  test: { environment: "happy-dom" },
  build: {
    target: "es2022",
    // The first versions with light-dark(). Anything older makes the CSS minifier rewrite it into
    // a form that no longer follows the page's inherited color-scheme.
    cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"],
    lib: {
      entry: "src/index.ts",
      name: "chimein",
      formats: ["iife", "es"],
      fileName: (format) => (format === "es" ? "chimein.mjs" : "chimein.js"),
      cssFileName: "chimein",
    },
  },
});
