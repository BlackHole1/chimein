// Copies the built widget next to the Worker so one deploy serves both the API and /chimein.js, /chimein.css.
import { cpSync, existsSync } from "node:fs";

const from = new URL("../../widget/dist/", import.meta.url);
if (!existsSync(from)) {
  console.error(
    "chimein: packages/widget/dist is missing. Run `vp run --filter @chimein-js/widget build` first.",
  );
  process.exit(1);
}
cpSync(from, new URL("../public/", import.meta.url), { recursive: true });
