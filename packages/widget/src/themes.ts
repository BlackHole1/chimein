/** A theme is a layout: the same markup drawn in a different shape. Colors come from the palette. */
export interface Theme {
  name: string;
  /** One line on what makes this layout different from the others. */
  summary: string;
}

export const themes: Array<Theme> = [
  {
    name: "plaintext",
    summary: "A mailing list. Monospace, no chrome, replies drawn as a tree of box characters.",
  },
  {
    name: "marginalia",
    summary:
      "Notes in the margin of the article. Serif, dates hang to the left, lined paper to write on.",
  },
  {
    name: "thread",
    summary: "Round avatars joined by rails, so the shape of the conversation shows at a glance.",
  },
  {
    name: "stamp",
    summary: "Thick outlines and hard shadows. Loud on purpose, with buttons that press down.",
  },
  {
    name: "bubble",
    summary: "A chat. Every comment is a speech bubble and the form is a message bar.",
  },
  {
    name: "card",
    summary: "A soft card for every comment. Replies are smaller cards hanging from a rail.",
  },
  {
    name: "timeline",
    summary: "A rail with a dot for every comment and the date leading, like a changelog.",
  },
  {
    name: "compact",
    summary: "Dense, for long discussions. One small line of meta and indent guides for depth.",
  },
  {
    name: "forum",
    summary:
      "An issue tracker. The avatar stands outside a box with a header strip that points at it.",
  },
  {
    name: "quote",
    summary: "Every comment is a pull quote behind a bar, signed underneath.",
  },
];

/** The layout of a section that names no theme. */
export const defaultTheme = "plaintext";
