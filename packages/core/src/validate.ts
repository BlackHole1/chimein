import type { ChimeinConfig, LocaleSettings } from "./config.ts";
import { format } from "./i18n.ts";
import type { Strings } from "./i18n.ts";
import type { CommentInput, ErrorCode } from "./types.ts";
import { countWords } from "./words.ts";

export const NAME_MAX_LENGTH = 60;
export const EMAIL_MAX_LENGTH = 254;
export const PAGE_MAX_LENGTH = 512;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ValidationError {
  code: ErrorCode;
  field: "body" | "name" | "email" | "page" | null;
  /** The limit that was violated, when there is one. */
  n?: number;
}

export interface NormalizedInput {
  page: string;
  body: string;
  name: string | null;
  email: string | null;
  replyTo: string | null;
  private: boolean;
}

type Rules = Pick<ChimeinConfig, "fields" | "maxLength" | "privateComments">;

function clean(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.replaceAll(/\s+/g, " ").trim();
  return trimmed === "" ? null : trimmed;
}

/** Trims everything and drops fields the config hides, so hidden inputs can never be smuggled in. */
export function normalizeInput(input: CommentInput, config: Rules): NormalizedInput {
  return {
    page: typeof input.page === "string" ? input.page.trim() : "",
    body: typeof input.body === "string" ? input.body.replaceAll(/\r\n?/g, "\n").trim() : "",
    name: config.fields.name === "hidden" ? null : clean(input.name),
    email: config.fields.email === "hidden" ? null : (clean(input.email)?.toLowerCase() ?? null),
    replyTo: typeof input.replyTo === "string" && input.replyTo !== "" ? input.replyTo : null,
    private: input.private === true,
  };
}

/** The single source of truth for comment rules. Runs in the browser for feedback and in the Worker for enforcement. */
export function validateComment(
  input: NormalizedInput,
  config: Rules,
  settings: Pick<LocaleSettings, "minWords">,
): ValidationError | null {
  if (input.page === "" || input.page.length > PAGE_MAX_LENGTH) {
    return { code: "page_required", field: "page" };
  }
  if (countWords(input.body) < settings.minWords || input.body === "") {
    return { code: "too_short", field: "body", n: Math.max(settings.minWords, 1) };
  }
  if (input.body.length > config.maxLength) {
    return { code: "too_long", field: "body", n: config.maxLength };
  }
  if (config.fields.name === "required" && input.name === null) {
    return { code: "name_required", field: "name" };
  }
  if (input.name !== null && input.name.length > NAME_MAX_LENGTH) {
    return { code: "name_too_long", field: "name", n: NAME_MAX_LENGTH };
  }
  if (config.fields.email === "required" && input.email === null) {
    return { code: "email_required", field: "email" };
  }
  if (input.email !== null && (input.email.length > EMAIL_MAX_LENGTH || !EMAIL.test(input.email))) {
    return { code: "email_invalid", field: "email" };
  }
  // A form baked before the setting was turned off can still send the flag. It must not be published instead.
  if (input.private && !config.privateComments) {
    return { code: "private_disabled", field: null };
  }
  return null;
}

export function errorMessage(error: { code: string; n?: number }, strings: Strings): string {
  const n = error.n ?? 0;
  switch (error.code) {
    case "too_short":
      return format(strings.errorTooShort, { n });
    case "too_long":
    case "name_too_long":
      return format(strings.errorTooLong, { n });
    case "name_required":
      return strings.errorNameRequired;
    case "email_required":
      return strings.errorEmailRequired;
    case "email_invalid":
      return strings.errorEmailInvalid;
    case "rate_limited":
      return strings.errorRateLimited;
    case "parent_not_found":
      return strings.errorParentNotFound;
    case "private_disabled":
      return strings.errorPrivateDisabled;
    default:
      return strings.errorNetwork;
  }
}
