import {
  errorMessage,
  localeSettings,
  normalizeInput,
  PAGE_PLACEHOLDER,
  renderSection,
  resolveConfig,
  toPublicConfig,
  validateComment,
} from "@chimein-js/core";
import type {
  Appearance,
  ChimeinConfig,
  CommentStatus,
  ExportData,
  PublicComment,
  PublicConfig,
  RenderOptions,
  UserConfig,
} from "@chimein-js/core";
import * as db from "./db.ts";
import {
  applyCors,
  errorResponse,
  HttpError,
  json,
  newId,
  newToken,
  readJson,
  safeEqual,
  sha256Hex,
} from "./http.ts";

export interface Env {
  DB: D1Database;
  /** Optional. Without the binding, or with rateLimit off in the config, requests are never throttled. */
  RATE_LIMITER?: RateLimit;
  /** Secret that authorizes the admin API and CLI. The admin API is disabled until it is set. */
  ADMIN_TOKEN?: string;
  /** Optional secret mixed into IP hashes. Falls back to ADMIN_TOKEN. */
  CHIMEIN_SALT?: string;
}

interface Context {
  request: Request;
  url: URL;
  env: Env;
  config: ChimeinConfig;
  publicConfig: PublicConfig;
}

type Handler = (ctx: Context, params: Array<string>) => Promise<Response>;

const routes: Array<[method: string, pattern: RegExp, handler: Handler, admin?: boolean]> = [
  ["GET", /^\/$/, info],
  ["GET", /^\/api\/comments$/, listComments],
  ["GET", /^\/api\/comments\.html$/, listCommentsHtml],
  ["POST", /^\/api\/comments$/, createComment],
  ["GET", /^\/api\/status$/, commentStatus],
  ["GET", /^\/api\/export$/, exportAll],
  ["DELETE", /^\/api\/comments\/([a-z0-9]+)$/, deleteOwn],
  ["POST", /^\/api\/comments\/([a-z0-9]+)\/like$/, (ctx, params) => like(ctx, params, true)],
  ["DELETE", /^\/api\/comments\/([a-z0-9]+)\/like$/, (ctx, params) => like(ctx, params, false)],
  ["GET", /^\/admin\/comments$/, adminList, true],
  ["GET", /^\/admin\/comments\/([a-z0-9]+)$/, adminGet, true],
  ["POST", /^\/admin\/comments\/([a-z0-9]+)\/(approve|reject)$/, adminReview, true],
  ["DELETE", /^\/admin\/comments\/([a-z0-9]+)$/, adminDelete, true],
  ["GET", /^\/admin\/stats$/, adminStats, true],
  ["GET", /^\/admin\/report$/, adminReport, true],
  ["GET", /^\/admin\/config$/, adminConfig, true],
];

/** Builds the Worker. Pass the object exported from chimein.config.ts. */
export function createApp(userConfig: UserConfig = {}): ExportedHandler<Env> {
  const config = resolveConfig(userConfig);
  const publicConfig = toPublicConfig(config);

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
      const ctx: Context = { request, url, env, config, publicConfig };

      let response: Response;
      try {
        if (request.method === "OPTIONS") {
          response = new Response(null, { status: 204 });
        } else {
          response = await dispatch(ctx, path);
        }
      } catch (error) {
        if (error instanceof HttpError) {
          response = errorResponse(error);
        } else {
          console.error(error);
          response = errorResponse(new HttpError(500, "bad_request", "Internal error."));
        }
      }
      return applyCors(request, response, config.allowedOrigins);
    },
  };
}

async function dispatch(ctx: Context, path: string): Promise<Response> {
  let pathMatched = false;
  for (const [method, pattern, handler, admin] of routes) {
    const match = pattern.exec(path);
    if (!match) {
      continue;
    }
    pathMatched = true;
    if (method !== ctx.request.method) {
      continue;
    }
    if (admin) {
      await requireAdmin(ctx);
    }
    return handler(ctx, match.slice(1));
  }
  if (pathMatched) {
    throw new HttpError(405, "bad_request", "Method not allowed.");
  }
  throw new HttpError(404, "not_found", "Not found.");
}

async function requireAdmin(ctx: Context): Promise<void> {
  const expected = ctx.env.ADMIN_TOKEN;
  if (!expected) {
    throw new HttpError(
      503,
      "unauthorized",
      "The admin API is disabled until the ADMIN_TOKEN secret is set.",
    );
  }
  const header = ctx.request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (token === "" || !(await safeEqual(token, expected))) {
    throw new HttpError(401, "unauthorized", "Invalid or missing admin token.");
  }
}

function requirePage(ctx: Context): string {
  const page = ctx.url.searchParams.get("page")?.trim();
  if (!page) {
    throw new HttpError(400, "page_required", 'The "page" query parameter is required.');
  }
  return page;
}

async function visitorHash(ctx: Context): Promise<string> {
  const ip = ctx.request.headers.get("cf-connecting-ip") ?? "unknown";
  const salt = ctx.env.CHIMEIN_SALT ?? ctx.env.ADMIN_TOKEN ?? "chimein";
  return sha256Hex(`${salt}|${ip}`);
}

async function throttle(ctx: Context, action: string, visitor: string): Promise<void> {
  if (!ctx.config.rateLimit || !ctx.env.RATE_LIMITER) {
    return;
  }
  const { success } = await ctx.env.RATE_LIMITER.limit({ key: `${action}:${visitor}` });
  if (!success) {
    const strings = localeSettings(ctx.config, ctx.url.searchParams.get("locale")).strings;
    throw new HttpError(429, "rate_limited", errorMessage({ code: "rate_limited" }, strings));
  }
}

async function info(): Promise<Response> {
  return json({ name: "chimein", api: "/api/comments?page=/your-page/" });
}

async function listComments(ctx: Context): Promise<Response> {
  const page = requirePage(ctx);
  const rows = await db.approvedForPage(ctx.env.DB, page);
  return json({ page, config: ctx.publicConfig, comments: rows.map(db.toPublic) });
}

/** Locale and appearance of a rendered section, taken from the query string. */
function presentation(url: URL): Pick<RenderOptions, "locale" | keyof Appearance> {
  const query = url.searchParams;
  return {
    locale: query.get("locale"),
    theme: query.get("theme"),
    palette: query.get("palette"),
    light: query.get("light"),
    dark: query.get("dark"),
    boxed: ["1", "true"].includes(query.get("boxed") ?? ""),
  };
}

async function listCommentsHtml(ctx: Context): Promise<Response> {
  const page = requirePage(ctx);
  const rows = await db.approvedForPage(ctx.env.DB, page);
  const html = renderSection(
    { config: ctx.publicConfig, comments: rows.map(db.toPublic) },
    {
      page,
      api: ctx.url.origin,
      ...presentation(ctx.url),
    },
  );
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      // The admin page keeps its token on this origin. Opened as a page of its own, what readers
      // wrote gets no scripts and no access to it. Fetching the fragment is not affected.
      "content-security-policy": "sandbox",
    },
  });
}

async function exportAll(ctx: Context): Promise<Response> {
  const withHtml = ["1", "true"].includes(ctx.url.searchParams.get("html") ?? "");
  const pages: ExportData["pages"] = {};
  for (const [page, rows] of await db.approvedByPage(ctx.env.DB)) {
    if (rows.length === 0) {
      continue;
    }
    const comments = rows.map(db.toPublic);
    pages[page] = { comments };
    if (withHtml) {
      pages[page].html = renderSection(
        { config: ctx.publicConfig, comments },
        {
          page,
          api: ctx.url.origin,
          ...presentation(ctx.url),
        },
      );
    }
  }
  const result: ExportData = { config: ctx.publicConfig, generatedAt: Date.now(), pages };
  if (withHtml) {
    // Lets static site generators bake the form into pages that have no comments yet.
    result.empty = renderSection(
      { config: ctx.publicConfig, comments: [] },
      {
        page: PAGE_PLACEHOLDER,
        api: ctx.url.origin,
        ...presentation(ctx.url),
      },
    );
  }
  return json(result);
}

async function createComment(ctx: Context): Promise<Response> {
  const body = await readJson(ctx.request);
  const locale = typeof body.locale === "string" ? body.locale : null;
  const settings = localeSettings(ctx.config, locale);
  const input = normalizeInput(body as never, ctx.config);
  const now = Date.now();

  // Bots fill every input. Pretend it worked so they do not learn to skip the trap.
  if (typeof body.website === "string" && body.website !== "") {
    return posted(
      fakeComment(input.page, input.body, now),
      ctx.config.selfDelete ? newToken() : null,
    );
  }

  const visitor = await visitorHash(ctx);
  await throttle(ctx, "post", visitor);

  const invalid = validateComment(input, ctx.config, settings);
  if (invalid) {
    throw new HttpError(422, invalid.code, errorMessage(invalid, settings.strings), {
      field: invalid.field,
      n: invalid.n,
    });
  }

  let parentId: string | null = null;
  let depth = 0;
  if (input.replyTo !== null) {
    if (ctx.config.maxDepth <= 1) {
      throw new HttpError(422, "replies_disabled", "Replies are turned off.");
    }
    let parent = await db.getRow(ctx.env.DB, input.replyTo);
    if (
      !parent ||
      parent.status !== "approved" ||
      parent.visibility !== "public" ||
      parent.deleted_at !== null ||
      parent.page !== input.page
    ) {
      throw new HttpError(
        422,
        "parent_not_found",
        errorMessage({ code: "parent_not_found" }, settings.strings),
      );
    }
    // Past the deepest level a reply attaches to the nearest ancestor that still has room below it.
    while (parent.depth + 1 >= ctx.config.maxDepth && parent.parent_id !== null) {
      const ancestor = await db.getRow(ctx.env.DB, parent.parent_id);
      if (!ancestor) {
        break;
      }
      parent = ancestor;
    }
    parentId = parent.id;
    depth = parent.depth + 1;
  }

  const status: CommentStatus = ctx.config.premoderation ? "pending" : "approved";
  // Only its hash is stored, so reading the database does not let anyone delete a comment.
  const token = ctx.config.selfDelete ? newToken() : null;
  const row: db.Row = {
    id: newId(),
    page: input.page,
    parent_id: parentId,
    reply_to_id: input.replyTo,
    depth,
    name: input.name,
    email: input.email,
    body: input.body,
    status,
    likes: 0,
    locale: settings.locale,
    ip_hash: visitor,
    created_at: now,
    reviewed_at: status === "approved" ? now : null,
    delete_hash: token === null ? null : await sha256Hex(token, 64),
    deleted_at: null,
    visibility: input.private ? "private" : "public",
  };
  await db.insertComment(ctx.env.DB, row);
  return posted({ ...db.toPublic(row), status }, token);
}

interface Posted {
  comment: PublicComment;
  /** Deletes this comment and no other. Missing when selfDelete is off. */
  token?: string;
}

function posted(comment: PublicComment, token: string | null): Response {
  const body: Posted = { comment };
  if (token !== null) {
    body.token = token;
  }
  return json(body, 201);
}

/**
 * Lets an author take back their own comment. The token came with the answer to their post and
 * fits that one comment only.
 */
async function deleteOwn(ctx: Context, [id]: Array<string>): Promise<Response> {
  if (!ctx.config.selfDelete) {
    throw new HttpError(403, "delete_disabled", "Deleting your own comment is turned off.");
  }
  await throttle(ctx, "delete", await visitorHash(ctx));
  const header = ctx.request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const row = id ? await db.getRow(ctx.env.DB, id) : null;
  if (!row) {
    throw new HttpError(404, "not_found", "Comment not found.");
  }
  if (
    token === "" ||
    row.delete_hash === null ||
    !(await safeEqual(await sha256Hex(token, 64), row.delete_hash))
  ) {
    throw new HttpError(403, "forbidden", "This token does not delete this comment.");
  }
  const emptied = await db.deleteOwn(ctx.env.DB, row.id, Date.now());
  if (!emptied) {
    await db.dropEmptied(ctx.env.DB, row.parent_id);
    return json({ id: row.id, removed: true });
  }
  // It has replies, but perhaps none anyone can see: then no place is kept for it in public.
  const shown = (await db.approvedForPage(ctx.env.DB, row.page)).some(
    (other) => other.id === row.id,
  );
  return json(
    shown
      ? { id: row.id, removed: false, comment: db.toPublic(emptied) }
      : { id: row.id, removed: true },
  );
}

function fakeComment(page: string, body: string, now: number): PublicComment {
  return {
    id: newId(),
    page,
    parentId: null,
    replyToId: null,
    depth: 0,
    name: null,
    body,
    likes: 0,
    createdAt: now,
    status: "pending",
  };
}

const MAX_STATUS_IDS = 50;

/** Lets a visitor follow the moderation of their own comments. Ids missing from the answer were deleted. */
async function commentStatus(ctx: Context): Promise<Response> {
  const ids = (ctx.url.searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => /^[a-z0-9]{1,40}$/.test(id))
    .slice(0, MAX_STATUS_IDS);
  return json({ statuses: await db.statuses(ctx.env.DB, ids) });
}

async function like(ctx: Context, [id]: Array<string>, liked: boolean): Promise<Response> {
  if (!ctx.config.likes) {
    throw new HttpError(404, "likes_disabled", "Likes are turned off.");
  }
  const visitor = await visitorHash(ctx);
  await throttle(ctx, "like", visitor);
  const likes = await db.setLike(ctx.env.DB, id, visitor, liked);
  if (likes === null) {
    throw new HttpError(404, "not_found", "Comment not found.");
  }
  return json({ id, likes, liked });
}

const STATUSES = ["pending", "approved", "rejected", "all"] as const;

function intParam(
  params: URLSearchParams,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = params.get(name);
  if (raw === null) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(
      400,
      "bad_request",
      `${name} must be an integer between ${min} and ${max}.`,
    );
  }
  return value;
}

async function adminList(ctx: Context): Promise<Response> {
  const params = ctx.url.searchParams;
  const status = (params.get("status") ?? "pending") as (typeof STATUSES)[number];
  if (!STATUSES.includes(status)) {
    throw new HttpError(400, "bad_request", `status must be one of ${STATUSES.join(", ")}.`);
  }
  const filter: db.ListFilter = {
    status,
    page: params.get("page"),
    privateOnly: ["1", "true"].includes(params.get("private") ?? ""),
    limit: intParam(params, "limit", 50, 1, 200),
    offset: intParam(params, "offset", 0, 0, Number.MAX_SAFE_INTEGER),
  };
  // Two more queries, so only for the admin page, which shows what they find.
  const [{ rows, total }, context] = await Promise.all([
    db.listForAdmin(ctx.env.DB, filter),
    params.get("context") === "1" ? db.contextForAdmin(ctx.env.DB, filter) : {},
  ]);
  return json({ comments: rows.map(db.toAdmin), total, ...context });
}

async function adminGet(ctx: Context, [id]: Array<string>): Promise<Response> {
  const row = await db.getRow(ctx.env.DB, id);
  if (!row) {
    throw new HttpError(404, "not_found", "Comment not found.");
  }
  return json({ comment: db.toAdmin(row) });
}

async function adminReview(ctx: Context, [id, action]: Array<string>): Promise<Response> {
  const row = await db.review(ctx.env.DB, id, action === "approve" ? "approved" : "rejected");
  if (!row) {
    throw new HttpError(404, "not_found", "Comment not found.");
  }
  return json({ comment: db.toAdmin(row) });
}

async function adminDelete(ctx: Context, [id]: Array<string>): Promise<Response> {
  const deleted = await db.deleteTree(ctx.env.DB, id);
  if (deleted === 0) {
    throw new HttpError(404, "not_found", "Comment not found.");
  }
  return json({ deleted });
}

async function adminStats(ctx: Context): Promise<Response> {
  return json(await db.stats(ctx.env.DB));
}

async function adminReport(ctx: Context): Promise<Response> {
  const params = ctx.url.searchParams;
  const days = intParam(params, "days", 30, 1, 366);
  const timeZone = params.get("tz") ?? "UTC";
  try {
    return json(await db.report(ctx.env.DB, days, timeZone, Date.now()));
  } catch (error) {
    if (error instanceof RangeError) {
      throw new HttpError(400, "bad_request", "tz must be a time zone such as Europe/Berlin.");
    }
    throw error;
  }
}

async function adminConfig(ctx: Context): Promise<Response> {
  return json({ config: ctx.config });
}
