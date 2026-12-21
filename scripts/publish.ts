// Publishes every public package of the workspace. The release workflow runs it; never by hand.
//   node scripts/publish.ts --tag latest
//   node scripts/publish.ts --dry-run     packs, lists what would go out, uploads nothing
//
// Two steps, because neither tool does the whole job:
//   1. bun packs. It turns "workspace:*" and "catalog:" into real versions, which npm cannot.
//      bun does not apply publishConfig, so the fields it overrides are moved up first.
//   2. npm uploads the tarball. Unlike bun it signs a provenance statement, and it supports
//      trusted publishing. It runs outside the workspace, where devEngines asks for bun.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

interface Manifest {
  name: string;
  private?: boolean;
  publishConfig?: Record<string, unknown>;
  [field: string]: unknown;
}

// What publishConfig may hold besides manifest fields: settings for the registry, not overrides.
const REGISTRY_SETTINGS = new Set(["access", "registry", "tag", "provenance"]);

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const tag = args.includes("--tag") ? (args[args.indexOf("--tag") + 1] ?? "") : "latest";
if (!/^[a-z][\w.-]*$/.test(tag)) {
  throw new Error("Usage: node scripts/publish.ts [--tag <dist-tag>] [--dry-run]");
}

const packages = new URL("../packages/", import.meta.url);
const out = mkdtempSync(join(tmpdir(), "chimein-publish-"));

try {
  // Dependencies before dependents, so a half finished release never points at a missing version.
  const names = readdirSync(packages).toSorted(
    (a, b) => Number(b === "core") - Number(a === "core"),
  );
  for (const name of names) {
    const dir = new URL(`${name}/`, packages);
    const file = new URL("package.json", dir);
    const original = readFileSync(file, "utf8");
    const manifest = JSON.parse(original) as Manifest;
    if (manifest.private) {
      continue;
    }

    const settings: Record<string, unknown> = {};
    const published: Manifest = { ...manifest, publishConfig: settings };
    for (const [field, value] of Object.entries(manifest.publishConfig ?? {})) {
      (REGISTRY_SETTINGS.has(field) ? settings : published)[field] = value;
    }

    const before = new Set(readdirSync(out));
    writeFileSync(file, `${JSON.stringify(published, null, 2)}\n`);
    try {
      execFileSync("vp", ["pm", "pack", "--pack-destination", out], {
        cwd: fileURLToPath(dir),
        stdio: ["ignore", "ignore", "inherit"],
      });
    } finally {
      writeFileSync(file, original);
    }
    const tarball = readdirSync(out).find((entry) => !before.has(entry));
    if (!tarball) {
      throw new Error(`bun packed nothing for ${manifest.name}`);
    }

    const publish = ["publish", tarball, "--access", "public", "--tag", tag];
    if (dryRun) {
      publish.push("--dry-run");
    } else if (process.env["GITHUB_ACTIONS"]) {
      publish.push("--provenance");
    }
    console.log(`${manifest.name}: npm ${publish.join(" ")}`);
    execFileSync("npm", publish, { cwd: out, stdio: "inherit" });
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
