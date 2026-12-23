import { defaultConfig, resolveConfig } from "@chimein-js/core";
import { describe, expect, it } from "vite-plus/test";
import {
  decode,
  encode,
  newDesign,
  parseHex,
  reading,
  safeName,
  side,
  toConfigFile,
  toCss,
  toSnippets,
  toUserConfig,
} from "../src/lib/design.ts";

describe("a design in a link", () => {
  it("survives the round trip", () => {
    const design = newDesign("solarized-light", "nord");
    design.theme = "card";
    design.light.colors.accent = "#9a3b0c";
    design.font = "serif";
    design.size = 1.0625;
    design.lineHeight = 1.75;
    design.boxed = true;
    design.name = "paper";
    design.worker = {
      name: "required",
      email: "hidden",
      minWords: 0,
      showMinWordsHint: true,
      premoderation: false,
      maxDepth: 5,
      likes: false,
      selfDelete: false,
      privateComments: true,
      credit: false,
      sort: "newest",
      formPosition: "bottom",
    };
    expect(decode(`#${encode(design)}`)).toEqual(design);
  });

  it("ignores what it does not understand", () => {
    expect(
      decode("#theme=nope&light=nord&light-colors=red-1-2-3-4-5&font=toString&size=99&line=x"),
    ).toEqual(newDesign());
  });

  it("ignores settings the Worker would refuse", () => {
    expect(
      decode(
        "#worker-name=maybe&worker-sort=toString&worker-minWords=1.5&worker-maxDepth=0&worker-likes=1",
      ),
    ).toEqual(newDesign());
    expect(decode("#worker-minWords=0").worker.minWords).toBe(0);
  });

  it("cannot carry markup or CSS in the name", () => {
    expect(decode(`#name=${encodeURIComponent('"]{}<script>')}`).name).toBe("script");
    expect(safeName("  ")).toBe("brand");
    expect(safeName("Nord")).toBe("my-nord");
  });
});

describe("the code it becomes", () => {
  it("is empty of CSS while everything is built in", () => {
    const design = newDesign("gruvbox-light");
    design.theme = "thread";
    expect(toCss(design)).toBe("");
    expect(toSnippets(design).html).toContain('data-chimein-theme="thread"');
    expect(toSnippets(design).html).toContain('data-chimein-light="gruvbox-light"');
    expect(toSnippets(design).html).not.toContain("data-chimein-dark");
  });

  it("names a changed palette and defines it", () => {
    const design = newDesign();
    design.dark.colors.accent = "#ffcc00";
    design.font = "inherit";
    expect(toCss(design)).toBe(`.chimein[data-chimein-dark="brand"] {
  --chimein-dark-bg: #0d1117;
  --chimein-dark-text: #f0f6fc;
  --chimein-dark-muted: #9198a1;
  --chimein-dark-border: #3d444d;
  --chimein-dark-accent: #ffcc00;
  --chimein-dark-danger: #f85149;
}

.chimein {
  --chimein-font: inherit;
}`);
    expect(toSnippets(design).hugo).toContain('dark = "brand"');
    expect(toSnippets(design).astro).toContain('dark="brand"');
  });
});

describe("the settings of the Worker", () => {
  it("lists only what was changed", () => {
    const design = newDesign();
    expect(toConfigFile(design)).toBe("");
    design.worker.email = "hidden";
    design.worker.sort = "newest";
    design.worker.maxDepth = 1;
    expect(toConfigFile(design)).toBe(`import { defineConfig } from "@chimein-js/core";

export default defineConfig({
  fields: { email: "hidden" },
  sort: "newest",
  maxDepth: 1,
});`);
  });

  it("is a config the Worker accepts", () => {
    const design = newDesign();
    expect(resolveConfig(toUserConfig(design))).toEqual(defaultConfig);
    design.worker.name = "required";
    expect(resolveConfig(toUserConfig(design)).fields).toEqual({
      name: "required",
      email: "optional",
    });
  });
});

describe("colors", () => {
  it("reads short and bare hex values", () => {
    expect(parseHex("#ABC")).toBe("#aabbcc");
    expect(parseHex("0969da")).toBe("#0969da");
    expect(parseHex("#12345")).toBeNull();
  });

  it("holds colors to the floors of the built-in palettes", () => {
    const { colors } = side("light", "github-light");
    expect(reading(colors, "accent")?.ok).toBe(true);
    expect(reading({ ...colors, accent: "#9ecbff" }, "accent")?.ok).toBe(false);
    expect(reading(colors, "border")).toBeNull();
  });
});
