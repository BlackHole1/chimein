import { defineConfig } from "@chimein-js/core";

// Everything here is optional. The values below are the defaults.
export default defineConfig({
  fields: { name: "optional", email: "optional" },
  minWords: 2,
  showMinWordsHint: false,
  premoderation: true,
  maxDepth: 3,
  likes: true,
  selfDelete: true,
  privateComments: false,
  rateLimit: true,
  sort: "oldest",
  formPosition: "top",
  credit: true,
  allowedOrigins: ["*"],
  defaultLocale: "en",
  locales: {
    // zh: { minWords: 4, showMinWordsHint: true },
  },
});
