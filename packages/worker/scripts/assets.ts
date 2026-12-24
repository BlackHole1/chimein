// Copies what the browser needs next to the Worker, so one deploy serves the API, the widget
// (/chimein.js, /chimein.css) and the admin page (/admin/).
import { cpSync, existsSync, rmSync } from "node:fs";

const target = new URL("../public/", import.meta.url);

function built(name: string): URL {
  const dist = new URL(`../../${name}/dist/`, import.meta.url);
  if (!existsSync(dist)) {
    console.error(
      `chimein: packages/${name}/dist is missing. Run \`vp run --filter @chimein-js/${name} build\` first.`,
    );
    process.exit(1);
  }
  return dist;
}

cpSync(built("widget"), target, { recursive: true });

// Its file names carry a hash, so the ones of the build before would pile up.
const admin = new URL("admin/", target);
rmSync(admin, { recursive: true, force: true });
cpSync(built("admin"), admin, { recursive: true });
