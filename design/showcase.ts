// Generates showcase.html, the page the README images are photographed from (see shots.ts).
// Every picture is the real renderer and the real stylesheet. Each .shot is shown on its own
// when the URL names it: showcase.html#hero-dark, or showcase.html#ja/hero-dark for a translation.
import { readFileSync, writeFileSync } from "node:fs";
import type { Appearance, PublicComment } from "../packages/core/src/index.ts";
import { palettes } from "../packages/widget/src/palettes.ts";
import type { Palette } from "../packages/widget/src/palettes.ts";
import { themes } from "../packages/widget/src/themes.ts";
import { copies } from "./locales.ts";
import { comments as original, thread, translate, traveller } from "./sample.ts";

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

const light = palettes.filter((palette) => palette.scheme === "light");
const dark = palettes.filter((palette) => palette.scheme === "dark");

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

// The themes picture is five columns of two, edge to edge. The number is the palette within its
// scheme, chosen so that no two neighbors share one or have backgrounds that look alike.
const quilt = [
  [
    ["plaintext", 0],
    ["stamp", 4],
  ],
  [
    ["marginalia", 1],
    ["forum", 2],
  ],
  [
    ["bubble", 3],
    ["compact", 4],
  ],
  [
    ["thread", 2],
    ["timeline", 0],
  ],
  [
    ["card", 3],
    ["quote", 1],
  ],
] as const;

const placed = new Set<string>(quilt.flat().map(([theme]) => theme));
const missing = themes.filter((theme) => !placed.has(theme.name)).map((theme) => theme.name);
if (missing.length > 0) {
  throw new Error(`no place in the themes picture for: ${missing.join(", ")}`);
}

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

/** What `chimein review` prints for one comment that gets approved (cli/internal/cli/cmd_review.go). */
function terminal({ id, name, page, body, createdAt }: PublicComment): string {
  const when = new Date(createdAt).toISOString().slice(0, 16).replace("T", " ");
  return `<pre><i>$</i> chimein review
<i>[1/1]</i>
<i class="pending">pending</i>   ${id}  <i>${when}</i>
${escape(page)}  ${escape(name ?? "Anonymous")}
    ${escape(body)}
[a]pprove  [r]eject  [d]elete  [s]kip  [q]uit > a
<i class="approved">approved</i></pre>`;
}

/** The lines of the rendered comment that carry its content, without the attributes for styling. */
function source(section: string): string {
  const find = (pattern: RegExp) => {
    const match = pattern.exec(section);
    if (!match) {
      throw new Error(`the renderer no longer writes ${pattern}`);
    }
    return match[0];
  };
  return `<pre>${escape(
    [
      `<li ${find(/id="chimein-[^"]+"/)}>`,
      `  ${find(/<span itemprop="name">.*?<\/span>/)}`,
      `  ${find(/<time[^>]*>.*?<\/time>/).replace(/<time[^>]*>/, "<time>")}`,
      `  ${find(/<p>.*?<\/p>/)}`,
      "</li>",
    ].join("\n"),
  )}</pre>`;
}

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

  // One block of a quilt: a conversation on the background of its palette, and a name under it.
  const block = (list: Array<PublicComment>, theme: string, palette: Palette, label: string) =>
    `<figure style="color:${palette.colors.text}">${draw(list, {
      theme,
      palette: palette.name,
    })}<figcaption>${label}</figcaption></figure>`;

  // Every theme at a glance: a comment with two replies, all of it in view. The compact theme has
  // room for two more.
  const [, first, second, third, spam, answered] = comments;
  const talk: Array<PublicComment> = [
    { ...first, parentId: null, replyToId: null, depth: 0 },
    { ...second, depth: 1 },
    { ...third, parentId: first.id, depth: 1 },
  ];
  const longer: Array<PublicComment> = [
    ...talk,
    { ...spam, parentId: null, replyToId: null, depth: 0 },
    { ...answered, depth: 1 },
  ];
  for (const scheme of SCHEMES) {
    const set = scheme === "light" ? light : dark;
    shot(
      `themes-${scheme}`,
      // What the tallest column needs. The sample comments are shorter in Chinese.
      locale.startsWith("zh") ? 732 : 806,
      "quilt",
      scheme,
      quilt
        .map(
          (column) =>
            `<div>${column
              .map(([theme, index]) =>
                block(theme === "compact" ? longer : talk, theme, set[index], theme),
              )
              .join("")}</div>`,
        )
        .join(""),
    );
  }

  // Every palette on the same two comments, the light ones above the dark ones.
  const pair: Array<PublicComment> = [
    { ...spam, name: "Noor", parentId: null, replyToId: null, depth: 0 },
    { ...answered, depth: 1 },
  ];
  shot(
    "palettes",
    locale.startsWith("zh") ? 606 : 640,
    "quilt",
    "",
    light
      .map(
        (palette, index) =>
          `<div>${[palette, dark[index]]
            .map((entry) => block(pair, "thread", entry, entry.name))
            .join("")}</div>`,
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

  // How a comment travels: the same one in the form, in the terminal, in the HTML and on the page.
  const note = { ...traveller, body: copy.note };
  for (const scheme of SCHEMES) {
    const look = { theme: "card", palette: `github-${scheme}` };
    const page = draw([note], look);
    const form = page
      .replace(/<textarea[^>]*>/, (tag) => `${tag}${escape(note.body)}`)
      .replace(
        '<input class="chimein-input" name="name"',
        (tag) => `${tag} value="${escape(note.name ?? "")}"`,
      );
    shot(
      `flow-${scheme}`,
      332,
      "flow",
      scheme,
      [form, terminal(note), source(page), page]
        .map((art, index) => {
          const [title, text] = copy.steps[index];
          return `<div class="step"><div class="art">${art}</div><div class="caption"><b>${title}</b><p>${text}</p></div></div>`;
        })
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
