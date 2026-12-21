// Generates themes.html: every theme with every palette, drawn by the real renderer and the real
// stylesheet. Build the widget first, then run: node design/build.ts
import { readFileSync, writeFileSync } from "node:fs";
import { comments, states, thread } from "./sample.ts";
import { palettes } from "../packages/widget/src/palettes.ts";
import { themes } from "../packages/widget/src/themes.ts";

const here = new URL(".", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, here), "utf8");

const title = (name: string) => name[0].toUpperCase() + name.slice(1);

const light = palettes.filter((palette) => palette.scheme === "light");
const dark = palettes.filter((palette) => palette.scheme === "dark");

const swatches = (name: string) => {
  const palette = palettes.find((candidate) => candidate.name === name)!;
  return Object.values(palette.colors)
    .map((color) => `<i style="background:${color}"></i>`)
    .join("");
};

const panel = (label: string, body: string) =>
  `<figure class="panel"><figcaption>${label}</figcaption>${body}</figure>`;

const options = (group: string, items: Array<[string, string]>, current: string) =>
  items
    .map(
      ([value, label]) =>
        `<button type="button" data-set="${group}" data-value="${value}" aria-pressed="${value === current}">${label}</button>`,
    )
    .join("");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>chimein themes and palettes</title>
<style>
${read("page.css")}
${read("../packages/widget/dist/chimein.css")}
</style>
</head>
<body>
<header class="intro">
  <h1>chimein themes and palettes</h1>
  <p>A theme decides the layout and a palette decides the colors. Any theme works with any palette: ${themes.length} themes times ${palettes.length} palettes. Everything below is drawn by the real renderer and the real chimein.css.</p>
</header>

<section class="block" id="playground">
  <h2>Playground <span>pick a theme and a palette</span></h2>
  <div class="controls">
    <div><b>Theme</b>${options(
      "theme",
      themes.map((theme) => [theme.name, theme.name]),
      "plaintext",
    )}</div>
    <div><b>Light palette</b>${options(
      "palette",
      light.map((palette) => [
        palette.name,
        `<span class="swatches">${swatches(palette.name)}</span>${palette.name}`,
      ]),
      "github-light",
    )}</div>
    <div><b>Dark palette</b>${options(
      "palette",
      dark.map((palette) => [
        palette.name,
        `<span class="swatches">${swatches(palette.name)}</span>${palette.name}`,
      ]),
      "github-light",
    )}</div>
  </div>
  <div class="stage">${thread(comments, { theme: "plaintext", palette: "github-light" }, "b1")}</div>
</section>

${themes
  .map(
    (theme) => `
<section class="block" id="${theme.name}">
  <h2>${title(theme.name)} <span>theme="${theme.name}"</span></h2>
  <p>${theme.summary}</p>
  <div class="grid two">
    ${panel("github-light", thread(comments, { theme: theme.name, palette: "github-light" }, "b1"))}
    ${panel("github-dark", thread(comments, { theme: theme.name, palette: "github-dark" }, "b1"))}
  </div>
</section>`,
  )
  .join("")}

<section class="block" id="states">
  <h2>Own, private and deleted <span>what a returning visitor sees</span></h2>
  <p>The visitor's own comments carry a delete button, the second one after the first click. The third comment was deleted and keeps its place for its reply. The last one is private.</p>
  ${themes
    .map(
      (theme) => `<div class="grid two">
    ${panel(`${theme.name}, github-light`, states({ theme: theme.name, palette: "github-light" }))}
    ${panel(`${theme.name}, github-dark`, states({ theme: theme.name, palette: "github-dark" }))}
  </div>`,
    )
    .join("")}
</section>

<section class="block" id="empty">
  <h2>Empty <span>before the first comment</span></h2>
  <div class="grid five">
    ${themes.map((theme) => panel(theme.name, thread([], { theme: theme.name, palette: "github-light" }))).join("")}
  </div>
</section>
<script>
const stage = document.querySelector(".stage .chimein");
document.querySelector(".controls").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-set]");
  if (!button) return;
  const { set, value } = button.dataset;
  if (value) stage.setAttribute("data-chimein-" + set, value);
  else stage.removeAttribute("data-chimein-" + set);
  for (const other of document.querySelectorAll('.controls button[data-set="' + set + '"]')) {
    other.setAttribute("aria-pressed", String(other === button));
  }
});
</script>
</body>
</html>
`;

writeFileSync(new URL("themes.html", here), html);
console.log(`wrote themes.html (${(html.length / 1024).toFixed(1)} KB)`);
