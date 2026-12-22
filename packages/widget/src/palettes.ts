/** The colors a palette has to provide. Each one becomes a --chimein-* custom property. */
export interface PaletteColors {
  /** The page background the palette is designed for. Only painted when the section is boxed. */
  bg: string;
  text: string;
  /** Dates, hints, actions at rest. */
  muted: string;
  /** Tree lines and dividers. */
  border: string;
  /** Links, the submit button, a given like. */
  accent: string;
  /** Errors and the "not approved" badge. */
  danger: string;
}

export interface Palette {
  name: string;
  scheme: "light" | "dark";
  colors: PaletteColors;
}

/**
 * The built-in palettes follow well-known editor and terminal color schemes: GitHub (Primer),
 * Solarized, Gruvbox, Catppuccin, Rosé Pine, Dracula and Nord. Every color is one the scheme
 * publishes, with the exceptions below, where the published color is too faint for small text on
 * the scheme's own background or on the surface the themes paint over it. Those were moved in
 * lightness only, hue and chroma kept, until they reach the contrast the tests ask for:
 *
 * - solarized-light: muted (base01 #586e75), accent (blue #268bd2), danger (red #dc322f); the
 *   border sits between base2 and base1
 * - catppuccin-latte: accent (mauve #8839ef), danger (red #d20f39)
 * - rose-pine-dawn: text (#575279), muted (subtle #797593), danger (love #b4637a)
 * - dracula: muted (comment #6272a4), danger (red #ff5555)
 * - nord: muted (nord3 #4c566a), danger (nord11 #bf616a)
 * - gruvbox-dark: danger (bright red #fb4934)
 *
 * Dracula's accent is its purple and not its pink, which is hard to tell from the danger red.
 */
export const palettes: Array<Palette> = [
  {
    name: "github-light",
    scheme: "light",
    colors: {
      bg: "#ffffff",
      text: "#1f2328",
      muted: "#59636e",
      border: "#d1d9e0",
      accent: "#0969da",
      danger: "#d1242f",
    },
  },
  {
    name: "solarized-light",
    scheme: "light",
    colors: {
      bg: "#fdf6e3",
      text: "#073642",
      muted: "#566c73",
      border: "#c5c8be",
      accent: "#006db2",
      danger: "#cd1e21",
    },
  },
  {
    name: "gruvbox-light",
    scheme: "light",
    colors: {
      bg: "#fbf1c7",
      text: "#3c3836",
      muted: "#665c54",
      border: "#d5c4a1",
      accent: "#076678",
      danger: "#9d0006",
    },
  },
  {
    name: "catppuccin-latte",
    scheme: "light",
    colors: {
      bg: "#eff1f5",
      text: "#4c4f69",
      muted: "#5c5f77",
      border: "#bcc0cc",
      accent: "#8535eb",
      danger: "#cf0637",
    },
  },
  {
    name: "rose-pine-dawn",
    scheme: "light",
    colors: {
      bg: "#faf4ed",
      text: "#534e75",
      muted: "#6a6683",
      border: "#cecacd",
      accent: "#286983",
      danger: "#a05169",
    },
  },
  {
    name: "github-dark",
    scheme: "dark",
    colors: {
      bg: "#0d1117",
      text: "#f0f6fc",
      muted: "#9198a1",
      border: "#3d444d",
      accent: "#4493f8",
      danger: "#f85149",
    },
  },
  {
    name: "dracula",
    scheme: "dark",
    colors: {
      bg: "#282a36",
      text: "#f8f8f2",
      muted: "#8c9ed2",
      border: "#44475a",
      accent: "#bd93f9",
      danger: "#ff736f",
    },
  },
  {
    name: "nord",
    scheme: "dark",
    colors: {
      bg: "#2e3440",
      text: "#d8dee9",
      muted: "#9da9bf",
      border: "#4c566a",
      accent: "#88c0d0",
      danger: "#f08d95",
    },
  },
  {
    name: "catppuccin-mocha",
    scheme: "dark",
    colors: {
      bg: "#1e1e2e",
      text: "#cdd6f4",
      muted: "#9399b2",
      border: "#45475a",
      accent: "#cba6f7",
      danger: "#f38ba8",
    },
  },
  {
    name: "gruvbox-dark",
    scheme: "dark",
    colors: {
      bg: "#282828",
      text: "#ebdbb2",
      muted: "#a89984",
      border: "#504945",
      accent: "#fabd2f",
      danger: "#ff6d55",
    },
  },
];

/** Used when the section names no palette: one for a light page, one for a dark page. */
export const defaultPalettes = { light: "github-light", dark: "github-dark" } as const;

export const colorNames = ["bg", "text", "muted", "border", "accent", "danger"] as const;

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** How much of the text color base.css mixes into the background for --chimein-surface. */
const SURFACE_TEXT = 0.06;

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** Paints a color over an opaque one and returns the opaque result. */
function paint(over: [number, number, number], alpha: number, under: string): string {
  const mixed = channels(under).map((value, i) =>
    Math.round(value * (1 - alpha) + (over[i] ?? 0) * alpha),
  );
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** The opaque color of --chimein-surface on the palette's background. */
export function surface(colors: PaletteColors): string {
  return paint(channels(colors.text), SURFACE_TEXT, colors.bg);
}

/** --chimein-avatar-tint in base.css, all but the hue, which is the author's. */
export const AVATAR_TINT = {
  light: { saturation: 0.7, lightness: 0.75, alpha: 0.45 },
  dark: { saturation: 0.7, lightness: 0.35, alpha: 0.26 },
} as const;

/** The opaque color of an avatar on the palette's background. */
export function avatar(colors: PaletteColors, scheme: Palette["scheme"], hue: number): string {
  const { saturation, lightness, alpha } = AVATAR_TINT[scheme];
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const at = (offset: number): number => {
    const k = (offset + hue / 30) % 12;
    return 255 * (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return paint([at(0), at(8), at(4)], alpha, colors.bg);
}

/** WCAG 2 contrast ratio between two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
