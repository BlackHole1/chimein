/**
 * The address of a page of the site. The Worker knows pages by their path only, so this needs the
 * site among the `allowedOrigins`. The path came with a comment: an address that ends up anywhere
 * but on the site is not linked.
 */
export function pageUrl(page: string, allowedOrigins: Array<string>): string | null {
  const site = allowedOrigins.find((origin) => origin !== "*" && !origin.includes("//localhost"));
  if (site === undefined || !page.startsWith("/")) {
    return null;
  }
  try {
    const url = new URL(page, site);
    return url.origin === new URL(site).origin ? url.href : null;
  } catch {
    return null;
  }
}
