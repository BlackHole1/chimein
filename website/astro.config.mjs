import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://chimein.bugs.cc",
  trailingSlash: "always",
  devToolbar: { enabled: false },
  vite: {
    build: {
      // The widget's stylesheet relies on light-dark(). An older target makes the minifier rewrite
      // it into a form that no longer follows the page's color-scheme.
      cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"],
    },
  },
});
