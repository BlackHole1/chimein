// The words of the site. English is the source: a change there goes into the other three files
// in the same commit.

export type ColorName = "bg" | "text" | "muted" | "border" | "accent" | "danger";

export interface Dict {
  /** BCP 47 tag: the lang attribute of the page and the locale the widget renders in. */
  locale: "en" | "zh-CN" | "zh-TW" | "ja";
  /** First segment of the URL. Empty for English. */
  path: string;
  /** The language's own name, for the language menu. */
  name: string;
  /** Where this language's guides live in the repository. */
  guides: {
    deploy: string;
    integrations: string;
    appearance: string;
    cli: string;
    api: string;
    contributing: string;
  };
  meta: {
    title: string;
    description: string;
    playgroundTitle: string;
    playgroundDescription: string;
    notFound: string;
    backHome: string;
  };
  nav: {
    themes: string;
    playground: string;
    docs: string;
    language: string;
    toDark: string;
    toLight: string;
    skip: string;
  };
  hero: {
    news: string;
    title: [string, string];
    lead: string;
    primary: string;
    secondary: string;
    caption: string;
    theme: string;
    palette: string;
  };
  /** Eight cells under the hero: a short title and one sentence. */
  facts: Array<[string, string]>;
  flow: {
    title: string;
    lead: string;
  };
  owner: {
    title: string;
    lead: string;
    reader: string;
    you: string;
    config: string;
    premoderation: string;
    privateComments: string;
    selfDelete: string;
    queue: string;
    empty: string;
    approve: string;
    reject: string;
    pending: string;
    secret: string;
    anonymous: string;
    note: string;
  };
  gallery: {
    title: string;
    lead: string;
    summaries: Record<string, string>;
    light: string;
    dark: string;
    more: string;
  };
  start: {
    title: string;
    lead: string;
    deploy: string;
    deployNote: string;
    add: string;
    addNote: string;
    moderate: string;
    moderateNote: string;
    guides: string;
    /** Title and what it covers, in the order of Dict["guides"]. */
    guideList: Array<[string, string]>;
  };
  playground: {
    title: string;
    lead: string;
    theme: string;
    palette: string;
    light: string;
    dark: string;
    base: string;
    colors: Record<ColorName, string>;
    contrast: string;
    onBg: string;
    onSurface: string;
    needs: string;
    ok: string;
    low: string;
    type: string;
    font: string;
    fonts: { theme: string; inherit: string; sans: string; serif: string; mono: string };
    size: string;
    lineHeight: string;
    boxed: string;
    boxedHint: string;
    name: string;
    reset: string;
    share: string;
    shared: string;
    output: string;
    css: string;
    outputNote: string;
    nothing: string;
    preview: string;
  };
  common: {
    copy: string;
    copied: string;
  };
  footer: {
    license: string;
    inspired: string;
    essay: string;
    releases: string;
  };
}
