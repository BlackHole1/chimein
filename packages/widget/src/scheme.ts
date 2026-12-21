type Scheme = "light" | "dark";

let probe: CanvasRenderingContext2D | null | undefined;

/** Any CSS color as [r, g, b, alpha 0-1]. Goes through a canvas because computed colors may be oklch(), color() and so on. */
function toRgba(color: string): [number, number, number, number] | null {
  if (probe === undefined) {
    try {
      probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    } catch {
      probe = null;
    }
  }
  if (!probe) {
    return null;
  }
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

/**
 * Whether the section sits on a light or a dark surface, read from what is actually painted behind it.
 * That covers every way a site may switch its colors: a class, a media query, or not at all.
 * Returns null when it cannot tell, and the stylesheet's own guess stays in charge.
 */
export function backdropScheme(el: Element): Scheme | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const rgba = toRgba(getComputedStyle(node).backgroundColor);
    if (!rgba) {
      return null;
    }
    const [r, g, b, alpha] = rgba;
    if (alpha >= 0.5) {
      return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? "dark" : "light";
    }
  }
  // Nothing painted: the browser's canvas shows, which is dark only if the page opted into it.
  const declared = getComputedStyle(document.documentElement).colorScheme;
  if (!declared.includes("dark")) {
    return "light";
  }
  return !declared.includes("light") || matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/**
 * Keeps data-chimein-scheme in step with the page. Leaves the section alone when the site
 * pinned a palette or set the scheme itself.
 */
export function followPage(el: HTMLElement): void {
  if (el.dataset.chimeinPalette || el.dataset.chimeinScheme) {
    return;
  }
  let timer = 0;
  const apply = (): void => {
    const scheme = backdropScheme(el);
    if (scheme && el.dataset.chimeinScheme !== scheme) {
      el.dataset.chimeinScheme = scheme;
    }
  };
  const schedule = (): void => {
    apply();
    // Sites often fade between schemes, so look again once a transition has had time to end.
    clearTimeout(timer);
    timer = window.setTimeout(apply, 400);
  };
  apply();
  const observer = new MutationObserver(schedule);
  for (const node of [document.documentElement, document.body]) {
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme", "data-bs-theme", "data-mode"],
    });
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", schedule);
}
