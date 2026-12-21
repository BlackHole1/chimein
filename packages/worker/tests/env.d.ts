import type { D1Migration } from "cloudflare:test";

declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      RATE_LIMITER: RateLimit;
      /** Injected by vite.config.ts so tests can create the schema. */
      TEST_MIGRATIONS: Array<D1Migration>;
    }
  }
}
