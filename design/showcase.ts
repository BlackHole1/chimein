// Generates showcase.html, the page the README images are photographed from (see shots.ts).
// Every picture is the real renderer and the real stylesheet. Each .shot is shown on its own
// when the URL names it: showcase.html#hero-dark, or showcase.html#ja/hero-dark for a translation.
import { readFileSync, writeFileSync } from "node:fs";
import type { Appearance, PublicComment } from "../packages/core/src/index.ts";
import { palettes } from "../packages/widget/src/palettes.ts";
import { themes } from "../packages/widget/src/themes.ts";
import { copies } from "./locales.ts";
import { comments as original, thread, translate } from "./sample.ts";

const here = new URL(".", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, here), "utf8");

export interface Shot {
  id: string;
  height: number;
  /** Folder under docs/assets: empty for English, otherwise the language. */
  dir: string;
  /** Device pixels per CSS pixel. Left out, shots.ts uses its default. */
  scale?: number;
}

const SCHEMES = ["light", "dark"] as const;
type Scheme = (typeof SCHEMES)[number];

const light = palettes.filter((palette) => palette.scheme === "light").map((p) => p.name);
const dark = palettes.filter((palette) => palette.scheme === "dark").map((p) => p.name);
const pick = (scheme: Scheme, index: number) =>
  (scheme === "light" ? light : dark)[index % light.length];

// The themes on the wall of the hero.
// The grid is four wide and tilted: the two tiles in the middle of the second row are the ones
// in full view, and they show the default theme and marginalia.
const wall = [
  ["card", "catppuccin-latte"],
  ["thread", "dracula"],
  ["bubble", "rose-pine-dawn"],
  ["forum", "github-dark"],
  ["marginalia", "solarized-light"],
  ["plaintext", "github-light"],
  ["timeline", "gruvbox-dark"],
  ["quote", "catppuccin-mocha"],
  ["stamp", "gruvbox-light"],
  ["compact", "nord"],
  ["bubble", "catppuccin-mocha"],
  ["card", "solarized-light"],
] as const;

const shots: Array<Shot & { html: string }> = [];

// The same pictures once per language. A shot of a translation is named "zh-CN/hero-light" and
// carries its language, so the browser picks that language's glyphs.
for (const copy of copies) {
  const { dir, locale } = copy;
  const comments = dir ? translate(copy.bodies) : original;
  const draw = (list: Array<PublicComment>, appearance: Appearance, replyTo?: string) =>
    thread(list, appearance, replyTo, locale);
  const shot = (id: string, height: number, kind: string, scheme: Scheme | "", html: string) => {
    const name = dir ? `id="${dir}/${id}" lang="${locale}"` : `id="${id}"`;
    shots.push({
      id,
      height,
      dir,
      html: `<section class="shot ${kind}" ${name} data-scheme="${scheme}" style="height:${height}px">${html}</section>`,
    });
  };

  // Hero: the wordmark and what it is, beside a wall of themes.
  for (const scheme of SCHEMES) {
    shot(
      `hero-${scheme}`,
      640,
      "hero",
      scheme,
      `<div class="wall"><div class="tilt">${wall
        .map(([theme, palette]) => draw(comments, { theme, palette }))
        .join("")}</div></div>
<div class="mark"><b>chimein</b><p>${copy.tagline.join("<br>")}</p><small>${copy.promise}</small></div>`,
    );
  }

  // Every theme at a glance.
  for (const scheme of SCHEMES) {
    shot(
      `themes-${scheme}`,
      736,
      "tiles",
      scheme,
      themes
        .map(
          (theme, index) =>
            `<figure class="tile"><div class="crop">${draw(comments, {
              theme: theme.name,
              palette: pick(scheme, index),
            })}</div><figcaption>${theme.name}</figcaption></figure>`,
        )
        .join(""),
    );
  }

  // Every palette on the same two comments.
  const [question, answer] = [comments[4], comments[5]];
  const pair: Array<PublicComment> = [
    { ...question, name: "Noor", parentId: null, replyToId: null, depth: 0 },
    { ...answer, depth: 1 },
  ];
  shot(
    "palettes",
    556,
    "tiles swatch",
    "",
    [...light, ...dark]
      .map(
        (palette) =>
          `<figure class="tile"><div class="crop">${draw(pair, {
            theme: "thread",
            palette,
          })}</div><figcaption>${palette}</figcaption></figure>`,
      )
      .join(""),
  );

  // One theme, full size, in the two default palettes.
  for (const theme of themes) {
    shot(
      `theme-${theme.name}`,
      760,
      "duo",
      "",
      `${draw(comments, { theme: theme.name, palette: "github-light" }, "b1")}${draw(
        comments,
        { theme: theme.name, palette: "github-dark" },
        "b1",
      )}`,
    );
  }

  // How a comment travels.
  for (const scheme of SCHEMES) {
    shot(
      `flow-${scheme}`,
      250,
      "flow",
      scheme,
      copy.steps
        .map(
          ([title, text], index) =>
            `<div class="step"><span>${index + 1}</span><b>${title}</b><p>${text}</p></div>`,
        )
        .join(""),
    );
  }
}

// The social preview of the repository: 1280x640 real pixels, opaque, English only. GitHub does
// not read it from the repository. Upload it under Settings > General > Social preview.
// "wall" shows the themes of the hero, "solo" one thread in the default theme.
interface Social {
  layout: "wall" | "solo";
  scheme: Scheme;
}
const SOCIAL: Social = { layout: "wall", scheme: "dark" };
{
  const [english] = copies;
  const art =
    SOCIAL.layout === "wall"
      ? `<div class="wall"><div class="tilt">${wall
          .map(([theme, palette]) => thread(original, { theme, palette }))
          .join("")}</div></div>`
      : `<div class="solo">${thread(original, {
          theme: "plaintext",
          palette: SOCIAL.scheme === "dark" ? "github-dark" : "github-light",
        })}</div>`;
  shots.push({
    id: "social-preview",
    height: 640,
    dir: "",
    scale: 1,
    html: `<section class="shot hero social" id="social-preview" data-scheme="${SOCIAL.scheme}" style="height:640px">${art}
<div class="mark"><b>chimein</b><p>${english.tagline.join("<br>")}</p><small>${english.promise}</small></div></section>`,
  });
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>chimein showcase</title>
<style>
${read("../packages/widget/dist/chimein.css")}
${read("showcase.css")}
</style>
</head>
<body>
${shots.map((entry) => entry.html).join("\n")}
</body>
</html>
`;

writeFileSync(new URL("showcase.html", here), html);
writeFileSync(
  new URL("showcase.json", here),
  JSON.stringify(shots.map(({ id, height, dir, scale }) => ({ id, height, dir, scale }))),
);
console.log(`wrote showcase.html (${shots.length} shots, ${(html.length / 1024).toFixed(1)} KB)`);
