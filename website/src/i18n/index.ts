import { en } from "./en.ts";
import { ja } from "./ja.ts";
import type { Dict } from "./types.ts";
import { zhCN } from "./zh-CN.ts";
import { zhTW } from "./zh-TW.ts";

export type { ColorName, Dict } from "./types.ts";

/** English first: it is the one served at the root. */
export const dicts: Array<Dict> = [en, zhCN, zhTW, ja];

export const REPO = "https://github.com/BlackHole1/chimein";

/** The dictionary of a URL segment. An unknown one cannot be built, so it is an error. */
export function dictFor(path: string | undefined): Dict {
  const found = dicts.find((dict) => dict.path === (path ?? ""));
  if (!found) {
    throw new Error(`No language is served at /${path}/`);
  }
  return found;
}

/** A page of the site in the given language, with the trailing slash the server expects. */
export function href(dict: Dict, page = ""): string {
  return `/${[dict.path, page].filter(Boolean).join("/")}/`.replace("//", "/");
}

/** A file of the repository on GitHub. */
export function repoFile(file: string): string {
  return `${REPO}/blob/main/${file}`;
}

/** One route per language: the root for English, /zh-cn/ and so on for the others. */
export function localePaths(): Array<{ params: { locale: string | undefined } }> {
  return dicts.map((dict) => ({ params: { locale: dict.path || undefined } }));
}
