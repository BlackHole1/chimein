import type { ErrorCode } from "@chimein-js/core";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
}

export function errorResponse(error: HttpError): Response {
  return json(
    { error: { code: error.code, message: error.message, ...error.extra } },
    error.status,
  );
}

const MAX_BODY_BYTES = 64 * 1024;

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new HttpError(413, "bad_request", "Request body is too large.");
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // fall through to the shared error below
  }
  throw new HttpError(400, "bad_request", "Request body must be a JSON object.");
}

export function applyCors(
  request: Request,
  response: Response,
  allowedOrigins: Array<string>,
): Response {
  const origin = request.headers.get("origin");
  const headers = new Headers(response.headers);
  if (allowedOrigins.includes("*")) {
    headers.set("access-control-allow-origin", "*");
  } else if (origin && allowedOrigins.includes(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.append("vary", "Origin");
  }
  headers.set("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
  headers.set("access-control-allow-headers", "content-type, authorization");
  headers.set("access-control-max-age", "86400");
  return new Response(response.body, { status: response.status, headers });
}

async function sha256(text: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
}

export async function sha256Hex(text: string, length = 32): Promise<string> {
  const bytes = new Uint8Array(await sha256(text));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length);
}

/** Compares secrets without leaking their length or content through timing. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(left, right);
}

const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** 20 random characters (about 103 bits). The id is the only secret guarding a pending comment's status. */
export function newId(): string {
  let id = "";
  while (id.length < 20) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      // 252 is the largest multiple of 36 that fits a byte; rejecting the rest keeps the distribution uniform.
      if (byte < 252 && id.length < 20) {
        id += ID_ALPHABET[byte % 36];
      }
    }
  }
  return id;
}

/** 40 random characters. Handed to the author of a comment once, and it deletes that comment only. */
export function newToken(): string {
  return newId() + newId();
}
