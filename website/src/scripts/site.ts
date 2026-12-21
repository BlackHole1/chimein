// What every page does: the color scheme, the palette the page wears, copy buttons and tabs.
export type Scheme = "light" | "dark";

const PREFIX = "chimein-site:";
const system = matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;

function save(key: string, value: string | null): void {
  try {
    if (value === null) {
      localStorage.removeItem(PREFIX + key);
    } else {
      localStorage.setItem(PREFIX + key, value);
    }
  } catch {
    // Storage is blocked. The choice lasts until the page is left.
  }
}

/** Changes the look of the whole page in one cross-fade where the browser can. */
export function restyle(change: () => void): void {
  if (
    typeof document.startViewTransition !== "function" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    change();
    return;
  }
  document.startViewTransition(change);
}

export function currentScheme(): Scheme {
  const pinned = root.dataset.theme;
  if (pinned === "light" || pinned === "dark") {
    return pinned;
  }
  return system.matches ? "dark" : "light";
}

function announce(): void {
  document.dispatchEvent(new Event("site:look"));
}

function applyScheme(pinned: Scheme | null): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pinned ?? "light dark";
  }
  if (pinned) {
    root.dataset.theme = pinned;
  } else {
    delete root.dataset.theme;
  }
  announce();
}

/** Going back to what the system asks for removes the override instead of pinning it. */
export function setScheme(scheme: Scheme): void {
  const pinned = scheme === (system.matches ? "dark" : "light") ? null : scheme;
  save("scheme", pinned);
  applyScheme(pinned);
}

export function setPalette(scheme: Scheme, name: string): void {
  root.dataset[scheme] = name;
  save(scheme, name);
  announce();
}

/** The palette the page wears for a scheme, or the given one when none was chosen. */
export function currentPalette(scheme: Scheme, fallback: string): string {
  return root.dataset[scheme] ?? fallback;
}

function onCopy(button: HTMLButtonElement): void {
  const source = button
    .closest("[data-copy-root]")
    ?.querySelector("[data-copy-source]:not([hidden])");
  void copyText(button, source?.textContent ?? "");
}

/** Copies a text and says so on the button for a moment. */
export async function copyText(button: HTMLButtonElement, text: string): Promise<void> {
  const label = button.querySelector("span") ?? button;
  const before = button.dataset.label ?? label.textContent ?? "";
  button.dataset.label = before;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
  label.textContent = button.dataset.done ?? before;
  setTimeout(() => {
    label.textContent = before;
  }, 1600);
}

function onTab(tab: HTMLButtonElement): void {
  const group = tab.closest("[data-tabs]");
  for (const other of group?.querySelectorAll<HTMLButtonElement>("[data-tab]") ?? []) {
    other.setAttribute("aria-pressed", String(other === tab));
  }
  for (const panel of group?.querySelectorAll<HTMLElement>("[data-panel]") ?? []) {
    panel.hidden = panel.dataset.panel !== tab.dataset.tab;
  }
}

/** Marks the swatches of the palettes in use and which scheme is showing. */
function paintSwatches(): void {
  const scheme = currentScheme();
  for (const swatch of document.querySelectorAll<HTMLElement>("[data-swatch]")) {
    const own = swatch.dataset.scheme === "dark" ? "dark" : "light";
    const name = currentPalette(own, `github-${own}`);
    swatch.setAttribute("aria-pressed", String(own === scheme && name === swatch.dataset.swatch));
  }
}

document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>("[data-menu][open]")) {
    if (!target || !menu.contains(target)) {
      menu.open = false;
    }
  }
  const button = target?.closest("button");
  if (!button) {
    return;
  }
  if (button.matches("[data-scheme-toggle]")) {
    restyle(() => setScheme(currentScheme() === "dark" ? "light" : "dark"));
  } else if (button.matches("[data-copy]")) {
    onCopy(button);
  } else if (button.matches("[data-tab]")) {
    onTab(button);
  } else if (button.dataset.swatch) {
    const name = button.dataset.swatch;
    const scheme = button.dataset.scheme === "dark" ? "dark" : "light";
    restyle(() => {
      setPalette(scheme, name);
      setScheme(scheme);
    });
  }
});

document.addEventListener("keydown", (event) => {
  const menu = document.querySelector<HTMLDetailsElement>("[data-menu][open]");
  if (event.key === "Escape" && menu) {
    menu.open = false;
    menu.querySelector("summary")?.focus();
  }
});

document.addEventListener("site:look", paintSwatches);
system.addEventListener("change", announce);

// Another tab changed the look.
addEventListener("storage", (event) => {
  const key = event.key?.startsWith(PREFIX) ? event.key.slice(PREFIX.length) : null;
  if (key === "scheme") {
    const value = event.newValue;
    applyScheme(value === "light" || value === "dark" ? value : null);
  } else if ((key === "light" || key === "dark") && event.newValue) {
    root.dataset[key] = event.newValue;
    announce();
  }
});

paintSwatches();
