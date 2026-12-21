// A design made in the playground: what it holds, how it fits into a link and the code it becomes.
import {
  colorNames,
  contrast,
  defaultPalettes,
  palettes,
  surface,
} from "../../../packages/widget/src/palettes.ts";
import type { PaletteColors } from "../../../packages/widget/src/palettes.ts";
import { defaultTheme, themes } from "../../../packages/widget/src/themes.ts";

export type Scheme = "light" | "dark";
export type ColorName = (typeof colorNames)[number];

export const fontStacks = {
  theme: null,
  inherit: "inherit",
  sans: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: "ui-monospace, Menlo, Consolas, monospace",
} as const;
export type FontName = keyof typeof fontStacks;

export interface Side {
  /** The built-in palette the colors started from. */
  base: string;
  colors: PaletteColors;
}

export interface Design {
  theme: string;
  light: Side;
  dark: Side;
  font: FontName;
  /** In rem. Null keeps the theme's own. */
  size: number | null;
  lineHeight: number | null;
  boxed: boolean;
  name: string;
}

export const SCHEMES = ["light", "dark"] as const;
export const DEFAULT_NAME = "brand";
const HEX = /^#[0-9a-f]{6}$/;

/** The colors of a built-in palette, as a copy to change. Unknown names get the default. */
export function side(scheme: Scheme, name: string): Side {
  const palette =
    palettes.find((item) => item.scheme === scheme && item.name === name) ??
    palettes.find((item) => item.name === defaultPalettes[scheme])!;
  return { base: palette.name, colors: { ...palette.colors } };
}

export function newDesign(
  light: string = defaultPalettes.light,
  dark: string = defaultPalettes.dark,
): Design {
  return {
    theme: defaultTheme,
    light: side("light", light),
    dark: side("dark", dark),
    font: "theme",
    size: null,
    lineHeight: null,
    boxed: false,
    name: DEFAULT_NAME,
  };
}

/** Whether any color differs from the palette the side started from. */
export function isCustom(design: Design, scheme: Scheme): boolean {
  const { base, colors } = design[scheme];
  const original = side(scheme, base).colors;
  return colorNames.some((name) => colors[name] !== original[name]);
}

/** "#ABC" and "abcdef" become "#aabbcc" and "#abcdef". Null when it is not a color. */
export function parseHex(text: string): string | null {
  let hex = text.trim().toLowerCase().replace(/^#?/, "#");
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    hex = `#${Array.from(hex.slice(1), (digit) => digit + digit).join("")}`;
  }
  return HEX.test(hex) ? hex : null;
}

/** A palette name that is safe in an attribute selector and not one of the built-in ones. */
export function safeName(text: string): string {
  const name = text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 32);
  if (!name) {
    return DEFAULT_NAME;
  }
  return palettes.some((palette) => palette.name === name) ? `my-${name}` : name;
}

export interface Reading {
  bg: number;
  /** Null for the text: only the smaller colors have to work on the surface as well. */
  surface: number | null;
  needs: number;
  ok: boolean;
}

/** How readable a color is, against the floors the built-in palettes keep. Null for the others. */
export function reading(colors: PaletteColors, name: ColorName): Reading | null {
  if (name === "bg" || name === "border") {
    return null;
  }
  const bg = contrast(colors[name], colors.bg);
  if (name === "text") {
    return { bg, surface: null, needs: 7, ok: bg >= 7 };
  }
  const onSurface = contrast(colors[name], surface(colors));
  return { bg, surface: onSurface, needs: 4.5, ok: Math.min(bg, onSurface) >= 4.5 };
}

function within(text: string | null, low: number, high: number): number | null {
  const value = Number(text);
  return text !== null && Number.isFinite(value) && value >= low && value <= high ? value : null;
}

/** The part of a link after "#". Defaults are left out, so a small change makes a short link. */
export function encode(design: Design): string {
  const params = new URLSearchParams();
  params.set("theme", design.theme);
  for (const scheme of SCHEMES) {
    const { base, colors } = design[scheme];
    if (base !== defaultPalettes[scheme]) {
      params.set(scheme, base);
    }
    if (isCustom(design, scheme)) {
      params.set(`${scheme}-colors`, colorNames.map((name) => colors[name].slice(1)).join("-"));
    }
  }
  if (design.font !== "theme") {
    params.set("font", design.font);
  }
  if (design.size !== null) {
    params.set("size", String(design.size));
  }
  if (design.lineHeight !== null) {
    params.set("line", String(design.lineHeight));
  }
  if (design.boxed) {
    params.set("boxed", "1");
  }
  if (design.name !== DEFAULT_NAME) {
    params.set("name", design.name);
  }
  return params.toString();
}

/** Reads a link. Anything it does not understand falls back to the given design. */
export function decode(hash: string, fallback: Design = newDesign()): Design {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const design = structuredClone(fallback);
  const theme = params.get("theme");
  if (themes.some((item) => item.name === theme)) {
    design.theme = theme!;
  }
  for (const scheme of SCHEMES) {
    const base = params.get(scheme);
    if (base) {
      design[scheme] = side(scheme, base);
    }
    const values = (params.get(`${scheme}-colors`) ?? "").split("-").map((value) => `#${value}`);
    if (values.length === colorNames.length && values.every((value) => HEX.test(value))) {
      for (const [index, name] of colorNames.entries()) {
        design[scheme].colors[name] = values[index]!;
      }
    }
  }
  const font = params.get("font");
  if (font && Object.hasOwn(fontStacks, font)) {
    design.font = font as FontName;
  }
  design.size = within(params.get("size"), 0.75, 1.5) ?? design.size;
  design.lineHeight = within(params.get("line"), 1.2, 2.2) ?? design.lineHeight;
  design.boxed = params.get("boxed") === "1" || design.boxed;
  design.name = safeName(params.get("name") ?? design.name);
  return design;
}

/** The rules a site adds to its stylesheet. Empty when built-in parts are enough. */
export function toCss(design: Design): string {
  const rules: Array<string> = [];
  for (const scheme of SCHEMES) {
    if (isCustom(design, scheme)) {
      const lines = colorNames.map(
        (name) => `  --chimein-${scheme}-${name}: ${design[scheme].colors[name]};`,
      );
      rules.push(`.chimein[data-chimein-${scheme}="${design.name}"] {\n${lines.join("\n")}\n}`);
    }
  }
  const type = [
    ["font", fontStacks[design.font]],
    ["font-size", design.size === null ? null : `${design.size}rem`],
    ["line-height", design.lineHeight],
  ].flatMap(([name, value]) => (value === null ? [] : [`  --chimein-${name}: ${value};`]));
  if (type.length > 0) {
    rules.push(`.chimein {\n${type.join("\n")}\n}`);
  }
  return rules.join("\n\n");
}

/** The appearance options that differ from the defaults, by option name. */
export function options(design: Design): Array<[string, string]> {
  const list: Array<[string, string]> = [];
  if (design.theme !== defaultTheme) {
    list.push(["theme", design.theme]);
  }
  for (const scheme of SCHEMES) {
    const name = isCustom(design, scheme) ? design.name : design[scheme].base;
    if (name !== defaultPalettes[scheme]) {
      list.push([scheme, name]);
    }
  }
  return list;
}

const API = "https://comments.example.com";

export interface Snippets {
  astro: string;
  hugo: string;
  html: string;
}

/** An opening tag, on one line while it is short. */
function tag(open: string, parts: Array<string>, close: string, end: string): string {
  return parts.length < 3
    ? `${open} ${parts.join(" ")}${close}`
    : `${open}\n${parts.map((part) => `  ${part}`).join("\n")}\n${end}`;
}

export function toSnippets(design: Design): Snippets {
  const chosen = options(design);
  const props = [
    `api="${API}"`,
    ...chosen.map(([name, value]) => `${name}="${value}"`),
    ...(design.boxed ? ["boxed"] : []),
  ];
  const attributes = [
    "data-chimein",
    `data-api="${API}"`,
    ...chosen.map(([name, value]) => `data-chimein-${name}="${value}"`),
    ...(design.boxed ? ["data-chimein-boxed"] : []),
  ];
  return {
    astro: `---\nimport Comments from "@chimein-js/astro/Comments.astro";\n---\n\n${tag("<Comments", props, " />", "/>")}`,
    hugo: [
      "# hugo.toml",
      "[params.chimein]",
      `api = "${API}"`,
      ...chosen.map(([name, value]) => `${name} = "${value}"`),
      ...(design.boxed ? ["boxed = true"] : []),
      "",
      "# in your single page template",
      '{{ partial "chimein.html" . }}',
    ].join("\n"),
    html: [
      tag("<section", attributes, "></section>", "></section>"),
      `<link rel="stylesheet" href="${API}/chimein.css" />`,
      `<script defer src="${API}/chimein.js"></script>`,
    ].join("\n"),
  };
}
