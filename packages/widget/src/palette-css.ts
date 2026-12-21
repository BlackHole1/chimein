import { colorNames, defaultPalettes, palettes } from "./palettes.ts";
import type { Palette } from "./palettes.ts";

/** Ancestors that sites commonly use to switch their color scheme by hand. */
const PAGE_SWITCHES = [".$", '[data-theme="$"]', '[data-bs-theme="$"]', '[data-mode="$"]'];

function declarations(palette: Palette): string {
  return colorNames
    .map((name) => `  --chimein-${palette.scheme}-${name}: ${palette.colors[name]};`)
    .join("\n");
}

function named(scheme: Palette["scheme"]): string {
  return palettes
    .filter((palette) => palette.scheme === scheme)
    .map((palette) => `[data-chimein-palette="${palette.name}"]`)
    .join(", ");
}

function find(name: string): Palette {
  const palette = palettes.find((candidate) => candidate.name === name);
  if (!palette) {
    throw new Error(`chimein: unknown palette "${name}"`);
  }
  return palette;
}

/**
 * The stylesheet for the built-in palettes.
 *
 * Each palette fills one of two slots, --chimein-light-* or --chimein-dark-*, and light-dark() picks
 * the slot from the section's color-scheme. By default that is inherited from the page, so a page
 * that never declared a dark scheme gets the light palette even when the visitor's system is dark.
 * Everything sits in :where(), so a plain `.chimein { ... }` rule on the site overrides any of it,
 * whatever the order of the stylesheets.
 */
export function paletteCss(): string {
  const out: Array<string> = [
    "/* Generated from src/palettes.ts by scripts/palettes.ts. Edit the palettes there. */",
    ":where(.chimein) {",
    declarations(find(defaultPalettes.light)),
    declarations(find(defaultPalettes.dark)),
    ...colorNames.map(
      (name) =>
        `  --chimein-${name}: light-dark(var(--chimein-light-${name}), var(--chimein-dark-${name}));`,
    ),
    "}",
  ];
  for (const palette of palettes) {
    out.push(
      // A pinned palette wins over the slots, so the slot only counts when nothing is pinned.
      `:where(.chimein:not([data-chimein-palette])[data-chimein-${palette.scheme}="${palette.name}"], .chimein[data-chimein-palette="${palette.name}"]) {`,
      declarations(palette),
      "}",
    );
  }
  out.push(
    "/* Which slot shows: the page's own switch, then the widget's reading of the page, then a pinned palette. */",
  );
  for (const scheme of ["dark", "light"] as const) {
    const switches = PAGE_SWITCHES.map((selector) => selector.replace("$", scheme)).join(", ");
    out.push(`:where(${switches}) :where(.chimein) {`, `  color-scheme: ${scheme};`, "}");
  }
  for (const scheme of ["light", "dark"] as const) {
    out.push(
      `:where(.chimein[data-chimein-scheme="${scheme}"]) {`,
      `  color-scheme: ${scheme};`,
      "}",
    );
  }
  for (const scheme of ["light", "dark"] as const) {
    out.push(`:where(.chimein:is(${named(scheme)})) {`, `  color-scheme: ${scheme};`, "}");
  }
  return `${out.join("\n")}\n`;
}
