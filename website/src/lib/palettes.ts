// The site wears the palettes it advertises. Every built-in palette becomes a set of custom
// properties on the root element, picked by data-light and data-dark.
import { colorNames, defaultPalettes, palettes } from "../../../packages/widget/src/palettes.ts";
import type { Palette } from "../../../packages/widget/src/palettes.ts";

export { defaultPalettes, palettes };
export type { Palette };

const prefix = { light: "--l-", dark: "--d-" } as const;

function declarations(palette: Palette): string {
  return colorNames
    .map((name) => `${prefix[palette.scheme]}${name}:${palette.colors[name]}`)
    .join(";");
}

/** Rules for the root element: the default pair first, then one rule per palette. */
export function sitePaletteCss(): string {
  const rules: Array<string> = [];
  for (const palette of palettes) {
    if (palette.name === defaultPalettes[palette.scheme]) {
      rules.unshift(`:root{${declarations(palette)}}`);
    }
    rules.push(`:root[data-${palette.scheme}="${palette.name}"]{${declarations(palette)}}`);
  }
  return rules.join("\n");
}
