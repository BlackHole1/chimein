// The words of the site. English is the source: a change there goes into the other three files
// in the same commit.
import type { FieldMode } from "@chimein-js/core";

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
    title: [string, string];
    lead: string;
    primary: string;
    secondary: string;
    caption: string;
    theme: string;
    palette: string;
  };
  about: {
    title: string;
    text: string;
    /** What it is about and one line on it. */
    rows: Array<[string, string]>;
  };
  owner: {
    title: string;
    lead: string;
    reader: string;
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
    /** Names the row of tabs over the controls. */
    settings: string;
    palette: string;
    light: string;
    dark: string;
    base: string;
    colors: Record<ColorName, string>;
    contrast: string;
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
    /** The settings that go into chimein.config.ts. Three switches share their words with "owner". */
    worker: {
      title: string;
      lead: string;
      name: string;
      email: string;
      modes: Record<FieldMode, string>;
      formPosition: string;
      positions: Record<"top" | "bottom", string>;
      sort: string;
      sorts: Record<"oldest" | "newest", string>;
      minWords: string;
      maxDepth: string;
      maxDepthHint: string;
      showMinWordsHint: string;
      likes: string;
      credit: string;
      note: string;
      nothing: string;
    };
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
