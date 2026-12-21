import type { APIRoute } from "astro";
import { dicts, href } from "../i18n/index.ts";

const PAGES = ["", "playground"];

export const GET: APIRoute = ({ site }) => {
  const absolute = (path: string) => new URL(path, site).href;
  const urls = PAGES.flatMap((page) =>
    dicts.map((dict) => {
      const alternates = dicts.map(
        (other) =>
          `<xhtml:link rel="alternate" hreflang="${other.locale}" href="${absolute(href(other, page))}"/>`,
      );
      return `<url><loc>${absolute(href(dict, page))}</loc>${alternates.join("")}</url>`;
    }),
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`,
    { headers: { "content-type": "application/xml" } },
  );
};
