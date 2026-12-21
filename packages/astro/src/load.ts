import { fetchExport } from "@chimein-js/core";
import type { ExportData } from "@chimein-js/core";

const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; data: Promise<ExportData | null> }>();

/**
 * Fetches every approved comment once and shares the result between all pages of a build.
 * The short lifetime only matters for `astro dev`, where it keeps the page reasonably fresh.
 */
export function loadComments(api: string): Promise<ExportData | null> {
  const hit = cache.get(api);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return hit.data;
  }
  const data = fetchExport(api).catch((error: unknown) => {
    // A build must not fail because the comment API is down. The widget fills the section in the browser instead.
    console.warn(`[chimein] could not fetch comments from ${api}:`, error);
    return null;
  });
  cache.set(api, { at: Date.now(), data });
  return data;
}
