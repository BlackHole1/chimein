// Photographs every shot of showcase.html into docs/assets with headless Chrome: English at the
// root, each translation in a folder named after its language.
// Run it through `vp run shots`, which builds the widget first. Pass names to retake only some.
// A bare name means that picture in every language:
//   node design/shots.ts hero-light ja/flow-dark
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Shot } from "./showcase.ts";
import "./showcase.ts";

const WIDTH = 1280;
const SCALE = 2;

const candidates = [
  process.env["CHROME"],
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];
const chrome = candidates.find((path) => path && existsSync(path));
if (!chrome) {
  throw new Error("Chrome not found. Set CHROME to the path of a Chrome or Chromium binary.");
}

const here = new URL(".", import.meta.url);
const page = new URL("showcase.html", here).href;
const out = fileURLToPath(new URL("../docs/assets/", here));
mkdirSync(out, { recursive: true });

const all = JSON.parse(readFileSync(new URL("showcase.json", here), "utf8")) as Array<Shot>;
const wanted = process.argv.slice(2);
const name = (shot: Shot) => (shot.dir ? `${shot.dir}/${shot.id}` : shot.id);
const shots =
  wanted.length > 0
    ? all.filter((shot) => wanted.includes(shot.id) || wanted.includes(name(shot)))
    : all;

const profile = mkdtempSync(join(tmpdir(), "chimein-shots-"));
const flags = [
  "--headless=new",
  "--hide-scrollbars",
  "--no-first-run",
  `--user-data-dir=${profile}`,
];

/** Asks the page how tall the pictures without a height of their own are. */
function measure(): Record<string, number> {
  const html = execFileSync(
    chrome!,
    [...flags, `--window-size=${WIDTH},800`, "--dump-dom", `${page}#measure`],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 },
  );
  const json = /<body>(\{.*?\})\s*<\/body>/.exec(html)?.[1];
  if (!json) {
    throw new Error("showcase.html did not report the heights of its pictures.");
  }
  return JSON.parse(json) as Record<string, number>;
}

try {
  const heights = measure();
  for (const shot of shots) {
    mkdirSync(join(out, shot.dir), { recursive: true });
    const file = join(out, shot.dir, `${shot.id}.png`);
    execFileSync(
      chrome,
      [
        ...flags,
        `--force-device-scale-factor=${shot.scale ?? SCALE}`,
        `--window-size=${WIDTH},${shot.height ?? heights[name(shot)]}`,
        "--default-background-color=00000000",
        `--screenshot=${file}`,
        `${page}#${name(shot)}`,
      ],
      { stdio: "ignore" },
    );
    // Optional: pngquant makes the files about four times smaller.
    try {
      execFileSync("pngquant", ["--force", "--skip-if-larger", "--output", file, "--", file], {
        stdio: "ignore",
      });
    } catch {
      // Not installed, or the result would have been larger. The picture is fine either way.
    }
    if (shot.id === "social-preview") {
      // The website serves it as its og:image.
      copyFileSync(file, fileURLToPath(new URL("../website/public/social-preview.png", here)));
    }
    console.log(`${name(shot)}.png ${(statSync(file).size / 1024).toFixed(0)} KB`);
  }
} finally {
  rmSync(profile, { recursive: true, force: true });
}
