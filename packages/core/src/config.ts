import { builtinFor } from "./i18n.ts";
import type { Strings } from "./i18n.ts";

export type FieldMode = "optional" | "required" | "hidden";

/** Settings that can be overridden for a single language. */
export interface LocaleOverride {
  minWords?: number;
  showMinWordsHint?: boolean;
  strings?: Partial<Strings>;
}

export interface ChimeinConfig {
  /** Whether the name and email inputs are optional, required, or not rendered at all. */
  fields: { name: FieldMode; email: FieldMode };
  /** Minimum comment length in words. A CJK character counts as one word. */
  minWords: number;
  /** Show the minimum length rule inside the textarea placeholder. */
  showMinWordsHint: boolean;
  /** Maximum comment length in characters. */
  maxLength: number;
  /** When on, new comments stay hidden until the site owner approves them. */
  premoderation: boolean;
  /** How many levels a thread can nest. Deeper replies are flattened into the last level. 1 turns replies off. */
  maxDepth: number;
  /** Show the like button. */
  likes: boolean;
  /**
   * Lets visitors delete their own comments. Posting returns a token that deletes that one
   * comment and nothing else, and the browser keeps it.
   */
  selfDelete: boolean;
  /** Offers a checkbox that sends the comment to the site owner only. Such a comment is never public. */
  privateComments: boolean;
  /** Use the Rate Limiting binding (if bound) for posting and liking. */
  rateLimit: boolean;
  /** Order of top level comments. Replies are always oldest first. */
  sort: "oldest" | "newest";
  /** Whether the comment form sits above or below the thread. */
  formPosition: "top" | "bottom";
  /** Show a small "Made with chimein" link under the comments. */
  credit: boolean;
  /** Origins allowed to call the API from a browser. "*" allows any. */
  allowedOrigins: Array<string>;
  /** Locale used when the page does not announce one. */
  defaultLocale: string;
  /** Per language overrides, keyed by BCP 47 tag ("zh", "zh-TW", "en"). */
  locales: Record<string, LocaleOverride>;
}

export type UserConfig = Partial<Omit<ChimeinConfig, "fields">> & {
  fields?: Partial<ChimeinConfig["fields"]>;
};

/** The subset of the config that is safe and useful to send to browsers. */
export type PublicConfig = Omit<ChimeinConfig, "allowedOrigins" | "rateLimit">;

export const defaultConfig: ChimeinConfig = {
  fields: { name: "optional", email: "optional" },
  minWords: 2,
  showMinWordsHint: false,
  maxLength: 5000,
  premoderation: true,
  maxDepth: 3,
  likes: true,
  selfDelete: true,
  privateComments: false,
  rateLimit: true,
  sort: "oldest",
  formPosition: "top",
  credit: true,
  allowedOrigins: ["*"],
  defaultLocale: "en",
  locales: {},
};

/** Identity helper that gives chimein.config.ts type checking and completion. */
export function defineConfig(config: UserConfig): UserConfig {
  return config;
}

const FIELD_MODES: Array<FieldMode> = ["optional", "required", "hidden"];

export function resolveConfig(user: UserConfig = {}): ChimeinConfig {
  const config: ChimeinConfig = {
    ...defaultConfig,
    ...user,
    fields: { ...defaultConfig.fields, ...user.fields },
    locales: { ...user.locales },
  };
  for (const key of ["name", "email"] as const) {
    if (!FIELD_MODES.includes(config.fields[key])) {
      throw new Error(`chimein: fields.${key} must be one of ${FIELD_MODES.join(", ")}`);
    }
  }
  assertInt("minWords", config.minWords, 0);
  assertInt("maxLength", config.maxLength, 1);
  assertInt("maxDepth", config.maxDepth, 1);
  for (const [locale, override] of Object.entries(config.locales)) {
    if (override.minWords !== undefined) {
      assertInt(`locales.${locale}.minWords`, override.minWords, 0);
    }
  }
  return config;
}

function assertInt(name: string, value: number, min: number): void {
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`chimein: ${name} must be an integer >= ${min}`);
  }
}

export function toPublicConfig(config: ChimeinConfig): PublicConfig {
  const { allowedOrigins: _origins, rateLimit: _rateLimit, ...rest } = config;
  return rest;
}

export interface LocaleSettings {
  locale: string;
  minWords: number;
  showMinWordsHint: boolean;
  strings: Strings;
}

/** Merges the global settings with the closest locale override ("zh-CN" falls back to "zh"). */
export function localeSettings(
  config: Pick<ChimeinConfig, "minWords" | "showMinWordsHint" | "defaultLocale" | "locales">,
  locale?: string | null,
): LocaleSettings {
  const tag = normalizeLocale(locale) ?? normalizeLocale(config.defaultLocale) ?? "en";
  const override = findOverride(config.locales, tag);
  return {
    locale: tag,
    minWords: override.minWords ?? config.minWords,
    showMinWordsHint: override.showMinWordsHint ?? config.showMinWordsHint,
    strings: { ...builtinFor(tag), ...override.strings },
  };
}

function normalizeLocale(locale?: string | null): string | null {
  if (!locale) {
    return null;
  }
  const tag = locale.trim().replaceAll("_", "-");
  return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag) ? tag : null;
}

function findOverride(locales: Record<string, LocaleOverride>, tag: string): LocaleOverride {
  const wanted = tag.toLowerCase();
  const entries = Object.entries(locales).map(
    ([key, value]) => [key.toLowerCase(), value] as const,
  );
  const parts = wanted.split("-");
  while (parts.length > 0) {
    const candidate = parts.join("-");
    const hit = entries.find(([key]) => key === candidate);
    if (hit) {
      return hit[1];
    }
    parts.pop();
  }
  return {};
}
