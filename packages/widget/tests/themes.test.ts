// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import { defaultTheme, themes } from "../src/themes.ts";

const styles = new URL("../src/styles/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, styles), "utf8");

test("ships ten themes with unique names and a default among them", () => {
  expect(themes).toHaveLength(10);
  expect(new Set(themes.map((theme) => theme.name)).size).toBe(themes.length);
  expect(themes.map((theme) => theme.name)).toContain(defaultTheme);
});

test("every theme has a stylesheet, and index.css imports exactly those", () => {
  const files = readdirSync(new URL("themes/", styles)).map((file) => file.replace(/\.css$/, ""));
  expect(files.toSorted()).toEqual(themes.map((theme) => theme.name).toSorted());
  const imported = [...read("index.css").matchAll(/themes\/([\w-]+)\.css/g)].map(
    (match) => match[1],
  );
  expect(imported).toEqual(themes.map((theme) => theme.name));
});

test.each(themes)("$name only styles its own sections", ({ name }) => {
  const css = read(`themes/${name}.css`).replaceAll(/\/\*[\s\S]*?\*\//g, "");
  // Top-level rules start in column 0. Everything else is nested inside one of them.
  const selectors = [...css.matchAll(/^([^\s@}][^{]*)\{/gm)].map((match) => match[1]!.trim());
  expect(selectors.length).toBeGreaterThan(0);
  for (const selector of selectors) {
    expect(selector).toContain(`[data-chimein-theme="${name}"]`);
  }
});

test("only the default theme applies to a section that names none", () => {
  for (const { name } of themes) {
    const fallback = read(`themes/${name}.css`).includes(":not([data-chimein-theme])");
    expect(fallback, name).toBe(name === defaultTheme);
  }
});

test.each([...themes.map((theme) => `themes/${theme.name}.css`), "base.css"])(
  "%s takes every color from the palette",
  (path) => {
    const css = read(path).replaceAll(/\/\*[\s\S]*?\*\//g, "");
    const literals = css.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/gi) ?? [];
    // The avatar tint is the one color that is not in a palette: a hue derived from the author's name.
    const allowed = path === "base.css" ? ["hsl("] : [];
    expect(literals.filter((literal) => !allowed.includes(literal))).toEqual([]);
    expect(css).not.toMatch(/:\s*(?:white|black)\b/);
  },
);

test.each(themes)("$name fills nothing with a color that glares or hides text", ({ name }) => {
  const css = read(`themes/${name}.css`).replaceAll(/\/\*[\s\S]*?\*\//g, "");
  const fills = [...css.matchAll(/(?:^|[\s;{])(?:background(?:-color)?|--_ink):\s*([^;]+);/g)].map(
    (match) => match[1]!.trim(),
  );
  for (const fill of fills) {
    // The text of a dark palette is nearly white. A solid block of it is for light palettes only.
    expect(fill).not.toBe("var(--chimein-text)");
    // Colored text has no contrast to spare on a tint of the accent or on a stronger avatar.
    expect(fill).not.toMatch(/var\(--chimein-(?:accent|danger|avatar-tint)\)[^,]*, transparent/);
  }
  expect(css).not.toMatch(/box-shadow:[^;]*\d(?:px)? var\(--chimein-text\)/);
});
