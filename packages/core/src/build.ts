import type { PublicConfig } from "./config.ts";
import { appearanceAttributes, behaviorAttributes, escapeHtml, renderSection } from "./render.ts";
import type { RenderOptions } from "./render.ts";
import type { PublicComment } from "./types.ts";

/** Stands in for the page key inside ExportData.empty. Replace it with the real page key. */
export const PAGE_PLACEHOLDER = "__CHIMEIN_PAGE__";

/** Response of GET /api/export: every approved comment of the site, grouped by page. */
export interface ExportData {
  config: PublicConfig;
  generatedAt: number;
  pages: Record<string, { comments: Array<PublicComment>; html?: string }>;
  /** Only with ?html=1: the section for a page without comments, with PAGE_PLACEHOLDER as its page. */
  empty?: string;
}

function trimApi(api: string): string {
  return api.replace(/\/+$/, "");
}

/** Downloads all approved comments in one request. Call it once per build and reuse the result for every page. */
export async function fetchExport(api: string, init?: RequestInit): Promise<ExportData> {
  const response = await fetch(`${trimApi(api)}/api/export`, init);
  if (!response.ok) {
    throw new Error(`chimein: export failed with HTTP ${response.status}`);
  }
  return (await response.json()) as ExportData;
}

/**
 * Renders the comment section of one page for a static site generator.
 * Without data (the API was unreachable during the build) it emits an empty shell that the widget fills in the browser.
 */
export function renderPage(
  data: ExportData | null,
  options: RenderOptions & { api: string },
): string {
  const api = trimApi(options.api);
  if (!data) {
    const attrs = [
      'class="chimein"',
      "data-chimein",
      `data-page="${escapeHtml(options.page)}"`,
      `data-api="${escapeHtml(api)}"`,
      ...appearanceAttributes(options),
      ...behaviorAttributes(options),
      options.locale ? `lang="${escapeHtml(options.locale)}"` : "",
    ].filter(Boolean);
    return `<section ${attrs.join(" ")}></section>`;
  }
  return renderSection(
    { config: data.config, comments: data.pages[options.page]?.comments ?? [] },
    { ...options, api },
  );
}
