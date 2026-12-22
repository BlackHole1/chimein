// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import { defaultTheme, themes } from "../src/themes.ts";

const styles = new URL("../src/styles/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, styles), "utf8");

test("ships ten themes with unique names and a default among them", () => {
  expect(themes).toHaveLength(10);
  expect(new Set(themes.map((theme) => theme.name)).size).toBe(themes.length);
  expect(themes.map((theme) => theme.name)).toContain(defaultTheme);
});

test("every theme has a stylesheet, and index.css imports exactly those", () => {
  const files = readdirSync(new URL("themes/", styles)).map((file) => file.replace(/\.css$/, ""));
  expect(files.toSorted()).toEqual(themes.map((theme) => theme.name).toSorted());
  const imported = [...read("index.css").matchAll(/themes\/([\w-]+)\.css/g)].map(
    (match) => match[1],
  );
  expect(imported).toEqual(themes.map((theme) => theme.name));
});

test.each(themes)("$name only styles its own sections", ({ name }) => {
  const css = read(`themes/${name}.css`).replaceAll(/\/\*[\s\S]*?\*\//g, "");
  // Top-level rules start in column 0. Everything else is nested inside one of them.
  const selectors = [...css.matchAll(/^([^\s@}][^{]*)\{/gm)].map((match) => match[1]!.trim());
  expect(selectors.length).toBeGreaterThan(0);
  for (const selector of selectors) {
    expect(selector).toContain(`[data-chimein-theme="${name}"]`);
  }
});

test("only the default theme applies to a section that names none", () => {
  for (const { name } of themes) {
    const fallback = read(`themes/${name}.css`).includes(":not([data-chimein-theme])");
    expect(fallback, name).toBe(name === defaultTheme);
  }
});

test.each([...themes.map((theme) => `themes/${theme.name}.css`), "base.css"])(
  "%s takes every color from the palette",
  (path) => {
    const css = read(path).replaceAll(/\/\*[\s\S]*?\*\//g, "");
    const literals = css.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/gi) ?? [];
    // The avatar tint is the one color that is not in a palette: a hue derived from the author's name.
    const allowed = path === "base.css" ? ["hsl("] : [];
    expect(literals.filter((literal) => !allowed.includes(literal))).toEqual([]);
    expect(css).not.toMatch(/:\s*(?:white|black)\b/);
  },
);

/** Splits the arguments of a CSS function at its top-level commas. */
function split(list: string): Array<string> {
  const parts = [""];
  let depth = 0;
  for (const char of list) {
    depth += char === "(" ? 1 : char === ")" ? -1 : 0;
    if (char === "," && depth === 0) {
      parts.push("");
    } else {
      parts[parts.length - 1] += char;
    }
  }
  return parts.map((part) => part.trim());
}

/** Every call of a CSS function in a value, as its arguments and the text around the call. */
function calls(value: string, name: string): Array<{ args: Array<string>; call: string }> {
  return [...value.matchAll(new RegExp(`(?<![\\w-])${name}\\(`, "g"))].map(({ index }) => {
    const start = index + name.length + 1;
    let end = start;
    for (let depth = 1; depth > 0 && end < value.length; end++) {
      depth += value[end] === "(" ? 1 : value[end] === ")" ? -1 : 0;
    }
    return { args: split(value.slice(start, end - 1)), call: value.slice(index, end) };
  });
}

/** The values a stylesheet paints with on a dark palette, its own --_variables filled in. */
function darkValues(css: string, property: string): Array<string> {
  const own = [...css.matchAll(/(--_[\w-]+):\s*([^;]+);/g)];
  const resolve = (value: string, seen: Array<string> = []): Array<string> => {
    const name = own
      .map((match) => match[1]!)
      .find((candidate) => value.includes(`(${candidate})`));
    if (name && !seen.includes(name)) {
      return own
        .filter((match) => match[1] === name)
        .flatMap((match) =>
          resolve(value.replaceAll(`var(${name})`, match[2]!.trim()), [...seen, name]),
        );
    }
    const [scheme] = calls(value, "light-dark");
    return scheme ? resolve(value.replace(scheme.call, scheme.args[1]!), seen) : [value];
  };
  const pattern = new RegExp(`(?<![\\w-])(?:${property}):\\s*([^;]+);`, "g");
  return [...css.matchAll(pattern)].flatMap((match) => resolve(match[1]!.trim()));
}

/** How much of the text color is in a value: 100 when it is used as it is. */
function textShare(value: string): number {
  let rest = value;
  let share = 0;
  for (const { args, call } of calls(value, "color-mix")) {
    rest = rest.replace(call, "");
    const [a = "", b = ""] = args.slice(1);
    const percent = (part: string) => /([\d.]+)%/.exec(part)?.[1];
    const first = Number(percent(a) ?? 100 - Number(percent(b) ?? 50));
    if (a.includes("var(--chimein-text)")) {
      share = Math.max(share, first);
    }
    if (b.includes("var(--chimein-text)")) {
      share = Math.max(share, Number(percent(b) ?? 100 - first));
    }
  }
  return rest.includes("var(--chimein-text)") ? 100 : share;
}

/** Whether a value thins out a color that has no contrast to spare for the text on it. */
function hidesText(value: string): boolean {
  return calls(value, "color-mix").some(
    ({ args }) =>
      args.some((arg) => arg.startsWith("transparent")) &&
      args.some((arg) => /var\(--chimein-(?:accent|danger|avatar-tint)\)/.test(arg)),
  );
}

test("the checks on fills see through variables, light-dark() and the order of a mix", () => {
  const share = (css: string, property = "background") =>
    Math.max(...darkValues(css, property).map(textShare));
  expect(share("--_a: var(--chimein-text); background: var(--_a);")).toBe(100);
  expect(share("--_s: 0 3px 0 var(--chimein-text); box-shadow: var(--_s);", "box-shadow")).toBe(
    100,
  );
  expect(share("background: color-mix(in srgb, var(--chimein-text) 90%, transparent);")).toBe(90);
  expect(share("background: color-mix(in srgb, transparent 20%, var(--chimein-text));")).toBe(80);
  expect(share("background: light-dark(var(--chimein-text), var(--chimein-muted));")).toBe(0);
  expect(share("background: light-dark(var(--chimein-muted), var(--chimein-text));")).toBe(100);
  expect(hidesText("color-mix(in srgb, transparent, var(--chimein-accent) 18%)")).toBe(true);
  expect(hidesText("color-mix(in srgb, var(--chimein-accent) 86%, var(--chimein-text))")).toBe(
    false,
  );
});

test.each(themes)("$name fills nothing with a color that glares or hides text", ({ name }) => {
  const css = read(`themes/${name}.css`).replaceAll(/\/\*[\s\S]*?\*\//g, "");
  // The text of a dark palette is nearly white. A block or a hard shadow of it is for light ones.
  for (const value of darkValues(css, "background(?:-color|-image)?|box-shadow")) {
    expect(textShare(value), value).toBeLessThanOrEqual(15);
  }
  // Colored text has no contrast to spare on a tint of the accent or on a weaker avatar.
  for (const value of darkValues(css, "background(?:-color)?")) {
    expect(hidesText(value), value).toBe(false);
  }
});
