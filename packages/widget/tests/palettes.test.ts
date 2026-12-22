// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import { paletteCss } from "../src/palette-css.ts";
import {
  avatar,
  AVATAR_TINT,
  contrast,
  defaultPalettes,
  palettes,
  surface,
} from "../src/palettes.ts";

test("ships five light and five dark palettes with unique names", () => {
  expect(palettes.filter((palette) => palette.scheme === "light")).toHaveLength(5);
  expect(palettes.filter((palette) => palette.scheme === "dark")).toHaveLength(5);
  expect(new Set(palettes.map((palette) => palette.name)).size).toBe(palettes.length);
  expect(palettes.find((palette) => palette.name === defaultPalettes.light)?.scheme).toBe("light");
  expect(palettes.find((palette) => palette.name === defaultPalettes.dark)?.scheme).toBe("dark");
});

test.each(palettes)("$name keeps its text readable", ({ colors }) => {
  expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(7);
  // Themes put these on the bare background and on --chimein-surface, nowhere else.
  for (const name of ["muted", "accent", "danger"] as const) {
    expect(contrast(colors[name], colors.bg), name).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors[name], surface(colors)), `${name} on surface`).toBeGreaterThanOrEqual(
      4.5,
    );
  }
});

test("the surface in base.css is the one the palettes are checked against", () => {
  const base = readFileSync(new URL("../src/styles/base.css", import.meta.url), "utf8");
  expect(base).toContain(
    "--chimein-surface: color-mix(in srgb, var(--chimein-text) 6%, transparent);",
  );
});

// The least contrast the docs ask of a palette of one's own, on backgrounds from plain to tinted.
const floors = (
  [
    ["light", "#ffffff", "#595959"],
    ["light", "#fbf1c7", "#505050"],
    ["dark", "#000000", "#959595"],
    ["dark", "#2e3440", "#c2c2c2"],
    // Yellow and olive backgrounds leave the least room, for a blue and a yellow avatar.
    ["light", "#ffff00", "#545454"],
    ["dark", "#1f1f0a", "#a8a8a8"],
    ["dark", "#251a04", "#a6a6a6"],
  ] as const
).map(([scheme, bg, text]) => ({
  name: `text ${text} on ${bg}`,
  scheme,
  colors: { bg, text, muted: text, border: text, accent: text, danger: text },
}));

test.each([...palettes, ...floors])(
  "$name keeps the initial in an avatar readable in every hue",
  ({ scheme, colors }) => {
    expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(7);
    const ratios = Array.from({ length: 360 }, (_, hue) =>
      contrast(colors.text, avatar(colors, scheme, hue)),
    );
    expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
  },
);

test("the avatar tint in base.css is the one the palettes are checked against", () => {
  const base = readFileSync(new URL("../src/styles/base.css", import.meta.url), "utf8");
  for (const { saturation, lightness, alpha } of Object.values(AVATAR_TINT)) {
    const [s, l, a] = [saturation, lightness, alpha].map((value) => `${Math.round(value * 100)}%`);
    expect(base).toContain(`hsl(var(--chimein-avatar-hue, 220) ${s} ${l} / ${a})`);
  }
});

test("src/styles/palettes.css is up to date with src/palettes.ts", () => {
  const file = readFileSync(new URL("../src/styles/palettes.css", import.meta.url), "utf8");
  expect(file, "run `vp run palettes` in packages/widget").toBe(paletteCss());
});

test("a pinned palette sets the scheme and beats the light and dark slots", () => {
  const css = paletteCss();
  expect(css).toContain(
    ':where(.chimein:not([data-chimein-palette])[data-chimein-dark="dracula"], .chimein[data-chimein-palette="dracula"])',
  );
  expect(css).toMatch(/\[data-chimein-palette="dracula"\][^{]*\{\n {2}color-scheme: dark;/);
});
