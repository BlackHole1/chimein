import { createContext, useContext } from "react";
import { ApiError } from "../lib/api.ts";
import { en } from "./en.ts";
import { ja } from "./ja.ts";
import type { Dict } from "./types.ts";
import { zhCN } from "./zh-CN.ts";
import { zhTW } from "./zh-TW.ts";

export type { Dict } from "./types.ts";

export const dicts: Array<Dict> = [en, zhCN, zhTW, ja];

/** The first language that is available, or English. */
export function pickDict(wanted: ReadonlyArray<string | null>): Dict {
  for (const tag of wanted) {
    const lower = tag?.toLowerCase() ?? "";
    const exact = dicts.find((dict) => dict.locale.toLowerCase() === lower);
    if (exact) {
      return exact;
    }
    if (/^zh\b/.test(lower)) {
      // The script, when it is given, says more than the region: zh-Hans-HK is simplified.
      const script = /\bhan[st]\b/.exec(lower)?.[0];
      const traditional = script ? script === "hant" : /\b(tw|hk|mo)\b/.test(lower);
      return traditional ? zhTW : zhCN;
    }
    const base = dicts.find((dict) => dict.locale === lower.split("-", 1)[0]);
    if (base) {
      return base;
    }
  }
  return en;
}

export const DictContext = createContext<Dict>(en);

export function useDict(): Dict {
  return useContext(DictContext);
}

/** What went wrong, in the language of the page where there is a text for it. */
export function explain(error: Error, t: Dict): string {
  if (error instanceof ApiError && error.kind !== "other" && error.kind !== "not_found") {
    return t.errors[error.kind];
  }
  return error.message;
}
