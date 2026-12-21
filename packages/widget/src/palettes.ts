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

export const palettes: Array<Palette> = [
  {
    name: "paper",
    scheme: "light",
    colors: {
      bg: "#ffffff",
      text: "#232323",
      muted: "#6b6b6b",
      border: "#c9c9c9",
      accent: "#8f5200",
      danger: "#b3261e",
    },
  },
  {
    name: "manila",
    scheme: "light",
    colors: {
      bg: "#f6f1e3",
      text: "#33302a",
      muted: "#6c6351",
      border: "#cfc5ac",
      accent: "#9a3b0c",
      danger: "#a52a1c",
    },
  },
  {
    name: "glacier",
    scheme: "light",
    colors: {
      bg: "#f3f6fa",
      text: "#1c2733",
      muted: "#566676",
      border: "#c3cfdb",
      accent: "#0b57a4",
      danger: "#b0282d",
    },
  },
  {
    name: "moss",
    scheme: "light",
    colors: {
      bg: "#f2f5ed",
      text: "#222d1d",
      muted: "#5a6850",
      border: "#c5d0b9",
      accent: "#2b6219",
      danger: "#a8301f",
    },
  },
  {
    name: "blossom",
    scheme: "light",
    colors: {
      bg: "#fbf3f5",
      text: "#30212a",
      muted: "#735b66",
      border: "#e0c8d0",
      accent: "#a01f55",
      danger: "#b02a1a",
    },
  },
  {
    name: "terminal",
    scheme: "dark",
    colors: {
      bg: "#1c1e21",
      text: "#d9d6cd",
      muted: "#96938b",
      border: "#4a4d53",
      accent: "#e6b84c",
      danger: "#ff8f80",
    },
  },
  {
    name: "midnight",
    scheme: "dark",
    colors: {
      bg: "#0f1626",
      text: "#d5dcec",
      muted: "#8792ab",
      border: "#2f3b56",
      accent: "#7fb2ff",
      danger: "#ff8f8f",
    },
  },
  {
    name: "forest",
    scheme: "dark",
    colors: {
      bg: "#14201a",
      text: "#d3dccf",
      muted: "#8a9889",
      border: "#34473b",
      accent: "#8fd17a",
      danger: "#ff9a85",
    },
  },
  {
    name: "plum",
    scheme: "dark",
    colors: {
      bg: "#1f1724",
      text: "#e0d6e4",
      muted: "#9b8ca7",
      border: "#473852",
      accent: "#e58fc4",
      danger: "#ff9488",
    },
  },
  {
    name: "ember",
    scheme: "dark",
    colors: {
      bg: "#211a17",
      text: "#e6dbd2",
      muted: "#a39387",
      border: "#4c3e36",
      accent: "#ff9166",
      danger: "#ff8a9a",
    },
  },
];

/** Used when the section names no palette: one for a light page, one for a dark page. */
export const defaultPalettes = { light: "paper", dark: "terminal" } as const;

export const colorNames = ["bg", "text", "muted", "border", "accent", "danger"] as const;

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG 2 contrast ratio between two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
