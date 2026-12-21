// Sets one version in the root and in every package, ready for a release tag.
//   vp run bump 1.2.3
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2] ?? "";
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
  throw new Error("Usage: vp run bump <version>, for example 1.2.3 or 1.3.0-beta.1");
}

const root = new URL("../", import.meta.url);
const files = [
  new URL("package.json", root),
  ...readdirSync(new URL("packages/", root)).map(
    (name) => new URL(`packages/${name}/package.json`, root),
  ),
];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  writeFileSync(file, text.replace(/^( {2}"version": )"[^"]*"/m, `$1"${version}"`));
}
console.log(`${files.length} package.json files are now at ${version}. Next: commit, then`);
console.log(`  git tag v${version} && git push origin v${version}`);
