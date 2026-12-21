// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import { paletteCss } from "../src/palette-css.ts";
import { contrast, defaultPalettes, palettes } from "../src/palettes.ts";

test("ships five light and five dark palettes with unique names", () => {
  expect(palettes.filter((palette) => palette.scheme === "light")).toHaveLength(5);
  expect(palettes.filter((palette) => palette.scheme === "dark")).toHaveLength(5);
  expect(new Set(palettes.map((palette) => palette.name)).size).toBe(palettes.length);
  expect(palettes.find((palette) => palette.name === defaultPalettes.light)?.scheme).toBe("light");
  expect(palettes.find((palette) => palette.name === defaultPalettes.dark)?.scheme).toBe("dark");
});

test.each(palettes)("$name keeps its text readable", ({ colors }) => {
  expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(7);
  for (const name of ["muted", "accent", "danger"] as const) {
    expect(contrast(colors[name], colors.bg), name).toBeGreaterThanOrEqual(4.5);
  }
});

test("src/styles/palettes.css is up to date with src/palettes.ts", () => {
  const file = readFileSync(new URL("../src/styles/palettes.css", import.meta.url), "utf8");
  expect(file, "run `vp run palettes` in packages/widget").toBe(paletteCss());
});

test("a pinned palette sets the scheme and beats the light and dark slots", () => {
  const css = paletteCss();
  expect(css).toContain(
    ':where(.chimein:not([data-chimein-palette])[data-chimein-dark="plum"], .chimein[data-chimein-palette="plum"])',
  );
  expect(css).toMatch(/\[data-chimein-palette="plum"\][^{]*\{\n {2}color-scheme: dark;/);
});
