// Generates showcase.html, the page the README images are photographed from (see shots.ts).
// Every picture is the real renderer and the real stylesheet. Each .shot is shown on its own
// when the URL names it: showcase.html#hero-dark
import { readFileSync, writeFileSync } from "node:fs";
import type { PublicComment } from "../packages/core/src/index.ts";
import { palettes } from "../packages/widget/src/palettes.ts";
import { themes } from "../packages/widget/src/themes.ts";
import { comments, thread } from "./sample.ts";

const here = new URL(".", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, here), "utf8");

export interface Shot {
  id: string;
  height: number;
}

const SCHEMES = ["light", "dark"] as const;
type Scheme = (typeof SCHEMES)[number];

const light = palettes.filter((palette) => palette.scheme === "light").map((p) => p.name);
const dark = palettes.filter((palette) => palette.scheme === "dark").map((p) => p.name);
const pick = (scheme: Scheme, index: number) =>
  (scheme === "light" ? light : dark)[index % light.length];

const shots: Array<Shot & { html: string }> = [];
const shot = (id: string, height: number, kind: string, scheme: Scheme | "", html: string) =>
  shots.push({
    id,
    height,
    html: `<section class="shot ${kind}" id="${id}" data-scheme="${scheme}" style="height:${height}px">${html}</section>`,
  });

// Hero: the wordmark and what it is, beside a wall of themes.
const wall = [
  ["card", "catppuccin-latte"],
  ["forum", "dracula"],
  ["bubble", "rose-pine-dawn"],
  ["plaintext", "github-dark"],
  ["thread", "solarized-light"],
  ["stamp", "gruvbox-dark"],
  ["timeline", "github-light"],
  ["quote", "catppuccin-mocha"],
  ["marginalia", "gruvbox-light"],
  ["compact", "nord"],
  ["bubble", "catppuccin-mocha"],
  ["card", "solarized-light"],
] as const;
for (const scheme of SCHEMES) {
  shot(
    `hero-${scheme}`,
    640,
    "hero",
    scheme,
    `<div class="wall"><div class="tilt">${wall
      .map(([theme, palette]) => thread(comments, { theme, palette }))
      .join("")}</div></div>
<div class="mark"><b>chimein</b><p>Comments for your personal blog,<br>on your own Cloudflare account.</p><small>No login, no tracker, no third party.</small></div>`,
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
          `<figure class="tile"><div class="crop">${thread(comments, {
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
        `<figure class="tile"><div class="crop">${thread(pair, {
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
    `${thread(comments, { theme: theme.name, palette: "github-light" }, "b1")}${thread(
      comments,
      { theme: theme.name, palette: "github-dark" },
      "b1",
    )}`,
  );
}

// How a comment travels.
const steps = [
  ["A reader writes", "Name and email are optional. The Worker stores the comment in your D1."],
  [
    "You approve",
    "chimein review walks the queue in your terminal. Until then only its author sees it.",
  ],
  ["The build bakes it in", "Approved comments become static HTML, so search engines read them."],
  ["The widget catches up", "In the browser it adds whatever was posted after the last build."],
];
for (const scheme of SCHEMES) {
  shot(
    `flow-${scheme}`,
    250,
    "flow",
    scheme,
    steps
      .map(
        ([title, text], index) =>
          `<div class="step"><span>${index + 1}</span><b>${title}</b><p>${text}</p></div>`,
      )
      .join(""),
  );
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
  JSON.stringify(shots.map(({ id, height }) => ({ id, height }))),
);
console.log(`wrote showcase.html (${shots.length} shots, ${(html.length / 1024).toFixed(1)} KB)`);
