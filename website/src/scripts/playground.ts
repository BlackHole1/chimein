// The playground: controls on one side, the real widget on the other, the code underneath.
import { mount } from "@chimein-js/widget";
import { colorNames, contrast, defaultPalettes } from "../../../packages/widget/src/palettes.ts";
import { DEMO_API, startDemoServer } from "../demo/server.ts";
import {
  decode,
  encode,
  fontStacks,
  newDesign,
  parseHex,
  reading,
  safeName,
  side,
  SCHEMES,
  toCss,
  toSnippets,
} from "../lib/design.ts";
import type { ColorName, Design, FontName, Scheme } from "../lib/design.ts";
import { conversation } from "../lib/sample.ts";
import { copyText, currentPalette, currentScheme, restyle, setPalette, setScheme } from "./site.ts";

const root = document.documentElement;
const page = document.querySelector<HTMLElement>("[data-playground]")!;
const preview = page.querySelector<HTMLElement>("[data-preview]")!;
const section = preview.querySelector<HTMLElement>(".chimein")!;

const one = <T extends HTMLElement>(selector: string): T => page.querySelector<T>(selector)!;
const all = <T extends HTMLElement>(selector: string): Array<T> =>
  Array.from(page.querySelectorAll<T>(selector));

const base = one<HTMLSelectElement>("[data-base]");
const font = one<HTMLSelectElement>("[data-font]");
const size = one<HTMLInputElement>("[data-size]");
const line = one<HTMLInputElement>("[data-line]");
const boxed = one<HTMLInputElement>("[data-boxed]");
const nameField = one<HTMLInputElement>("[data-name-field]");

const fresh = (): Design =>
  newDesign(
    currentPalette("light", defaultPalettes.light),
    currentPalette("dark", defaultPalettes.dark),
  );
let design = decode(location.hash, fresh());

/** The page wears the design only while its own controls stay readable in it. */
function wearable(scheme: Scheme): boolean {
  const { colors } = design[scheme];
  return contrast(colors.text, colors.bg) >= 4.5 && contrast(colors.muted, colors.bg) >= 3;
}

function wear(): void {
  for (const scheme of SCHEMES) {
    const { colors } = design[scheme];
    const readable = wearable(scheme);
    for (const name of colorNames) {
      const property = `--${scheme[0]}-${name}`;
      preview.style.setProperty(property, colors[name]);
      if (readable) {
        root.style.setProperty(property, colors[name]);
      } else {
        root.style.removeProperty(property);
      }
    }
  }
}

function showColors(): void {
  const scheme = currentScheme();
  const { colors } = design[scheme];
  let good = true;
  for (const row of all("[data-color]")) {
    const name = row.dataset.color as ColorName;
    const picker = row.querySelector<HTMLInputElement>('input[type="color"]');
    const text = row.querySelector<HTMLInputElement>('input[type="text"]');
    if (picker) {
      picker.value = colors[name];
    }
    if (text && document.activeElement !== text) {
      text.value = colors[name];
      text.removeAttribute("aria-invalid");
    }
    const ratio = row.querySelector<HTMLElement>("[data-ratio]");
    const result = reading(colors, name);
    if (ratio && result) {
      const lowest = Math.min(result.bg, result.surface ?? result.bg);
      // Rounded down, so a color just under the floor never reads as having reached it.
      ratio.textContent = (Math.floor(lowest * 10) / 10).toFixed(1);
      ratio.toggleAttribute("data-low", !result.ok);
      good &&= result.ok;
    }
  }
  one("[data-verdict-ok]").hidden = !good;
  one("[data-verdict-low]").hidden = good;
}

function showType(): void {
  const style = getComputedStyle(section);
  const rem = Number.parseFloat(getComputedStyle(root).fontSize);
  const own = Number.parseFloat(style.fontSize);
  const shownSize = design.size ?? own / rem;
  const shownLine = design.lineHeight ?? Number.parseFloat(style.lineHeight) / own;
  size.value = String(shownSize);
  line.value = String(shownLine);
  one("[data-size-value]").textContent = `${Number(shownSize.toFixed(4))}rem`;
  one("[data-line-value]").textContent = String(Number(shownLine.toFixed(2)));
}

function showCode(): void {
  const css = toCss(design);
  one("[data-css]").textContent = css;
  one("[data-css-block]").hidden = css === "";
  one("[data-css-none]").hidden = css !== "";
  const snippets = toSnippets(design);
  for (const code of all("[data-snippet]")) {
    code.textContent = snippets[code.dataset.snippet as keyof typeof snippets];
  }
}

function setOrRemove(name: string, value: string | null): void {
  if (value === null) {
    section.style.removeProperty(name);
  } else {
    section.style.setProperty(name, value);
  }
}

function update(): void {
  const scheme = currentScheme();
  section.dataset.chimeinTheme = design.theme;
  section.toggleAttribute("data-chimein-boxed", design.boxed);
  setOrRemove("--chimein-font", fontStacks[design.font]);
  setOrRemove("--chimein-font-size", design.size === null ? null : `${design.size}rem`);
  setOrRemove(
    "--chimein-line-height",
    design.lineHeight === null ? null : String(design.lineHeight),
  );
  wear();
  for (const button of all("[data-theme-name]")) {
    button.setAttribute("aria-pressed", String(button.dataset.themeName === design.theme));
  }
  for (const summary of all("[data-summary]")) {
    summary.hidden = summary.dataset.summary !== design.theme;
  }
  for (const button of all("[data-side]")) {
    button.setAttribute("aria-pressed", String(button.dataset.side === scheme));
  }
  for (const group of base.querySelectorAll("optgroup")) {
    group.hidden = group.dataset.scheme !== scheme;
    group.disabled = group.hidden;
  }
  base.value = design[scheme].base;
  font.value = design.font;
  boxed.checked = design.boxed;
  if (document.activeElement !== nameField) {
    nameField.value = design.name;
  }
  showColors();
  showType();
  showCode();
  history.replaceState(null, "", `#${encode(design)}`);
}

function changeColor(name: ColorName, value: string): void {
  design[currentScheme()].colors[name] = value;
  update();
}

startDemoServer(DEMO_API, conversation(root.lang), {
  premoderation: false,
  privateComments: true,
});
mount(section, { api: DEMO_API });

for (const button of all<HTMLButtonElement>("[data-theme-name]")) {
  button.addEventListener("click", () => {
    design.theme = button.dataset.themeName!;
    update();
  });
}
for (const button of all<HTMLButtonElement>("[data-side]")) {
  button.addEventListener("click", () => {
    restyle(() => setScheme(button.dataset.side === "dark" ? "dark" : "light"));
  });
}
for (const row of all("[data-color]")) {
  const name = row.dataset.color as ColorName;
  row.querySelector('input[type="color"]')?.addEventListener("input", (event) => {
    changeColor(name, (event.target as HTMLInputElement).value);
  });
  const text = row.querySelector<HTMLInputElement>('input[type="text"]');
  text?.addEventListener("input", () => {
    const value = parseHex(text.value);
    text.setAttribute("aria-invalid", String(value === null));
    if (value) {
      changeColor(name, value);
    }
  });
  text?.addEventListener("blur", showColors);
}
base.addEventListener("change", () => {
  const scheme = currentScheme();
  design[scheme] = side(scheme, base.value);
  restyle(() => {
    setPalette(scheme, base.value);
  });
});
font.addEventListener("change", () => {
  design.font = font.value as FontName;
  update();
});
size.addEventListener("input", () => {
  design.size = Number(size.value);
  update();
});
line.addEventListener("input", () => {
  design.lineHeight = Number(line.value);
  update();
});
boxed.addEventListener("change", () => {
  design.boxed = boxed.checked;
  update();
});
nameField.addEventListener("input", () => {
  design.name = safeName(nameField.value);
  update();
});
nameField.addEventListener("blur", update);
one("[data-reset]").addEventListener("click", () => {
  const { theme } = design;
  design = { ...newDesign(), theme };
  restyle(() => {
    for (const scheme of SCHEMES) {
      setPalette(scheme, defaultPalettes[scheme]);
    }
  });
});
const share = one<HTMLButtonElement>("[data-share]");
share.addEventListener("click", () => void copyText(share, location.href));

document.addEventListener("site:look", update);
addEventListener("hashchange", () => {
  design = decode(location.hash, fresh());
  update();
});
update();
