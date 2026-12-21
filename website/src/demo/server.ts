// A chimein Worker that lives in the page. The demos run the real widget against it, so nothing a
// visitor types leaves the browser. It answers the same routes with the same shapes as
// packages/worker and applies the same rules through @chimein-js/core.
import {
  errorMessage,
  localeSettings,
  normalizeInput,
  resolveConfig,
  toPublicConfig,
  validateComment,
} from "@chimein-js/core";
import type {
  ChimeinConfig,
  CommentInput,
  CommentStatus,
  PublicComment,
  PublicConfig,
  UserConfig,
} from "@chimein-js/core";

/** Origins that never resolve: .invalid is reserved. Requests to them are answered here. */
export const DEMO_API = "https://demo.chimein.invalid";
export const OWNER_API = "https://owner.chimein.invalid";

interface Stored extends Omit<PublicComment, "status" | "private" | "deleted"> {
  status: CommentStatus;
  private: boolean;
  deleted: boolean;
  token: string | null;
}

/** What the owner sees: the queue a moderator works through with the CLI. */
export interface QueueItem {
  id: string;
  name: string | null;
  body: string;
  status: CommentStatus;
  private: boolean;
}

export interface DemoServer {
  /** Changes the Worker's config, as editing chimein.config.ts and deploying would. */
  configure(patch: UserConfig): void;
  config(): ChimeinConfig;
  /** Comments that wait for the owner and private ones sent to them, newest first. */
  queue(): Array<QueueItem>;
  review(id: string, status: "approved" | "rejected"): void;
  /** Calls back after every change to the stored comments. */
  subscribe(listener: () => void): void;
}

let ids = 0;

function newId(): string {
  ids += 1;
  return `demo${Date.now().toString(36)}${ids}`;
}

/** Every body the routes answer with. */
type Answer =
  | { error: { code: string; message: string; field: string | null } }
  | { config: PublicConfig; comments: Array<PublicComment> }
  | { statuses: Record<string, CommentStatus> }
  | { comment: PublicComment; token?: string }
  | { likes: number }
  | { id: string; removed: boolean; comment?: PublicComment };

function json(status: number, body: Answer): Response {
  return Response.json(body, { status });
}

function fail(status: number, code: string, message: string, field?: string | null): Response {
  return json(status, { error: { code, message, field: field ?? null } });
}

function toPublic(comment: Stored): PublicComment {
  const { status: _status, private: _private, deleted, token: _token, ...rest } = comment;
  return deleted ? { ...rest, name: null, body: "", likes: 0, deleted: true } : rest;
}

interface Post {
  input: CommentInput;
  locale: string | null;
  /** The hidden field was filled in, which only bots do. */
  trap: boolean;
}

function parseInput(text: string): Post {
  const raw = JSON.parse(text) as Partial<Record<string, string | boolean | null>>;
  const field = (key: string): string | null => {
    const value = raw[key];
    return typeof value === "string" ? value : null;
  };
  return {
    input: {
      page: field("page") ?? "",
      body: field("body") ?? "",
      name: field("name"),
      email: field("email"),
      replyTo: field("replyTo"),
      private: raw.private === true,
    },
    locale: field("locale"),
    trap: (field("website") ?? "") !== "",
  };
}

class Server implements DemoServer {
  private settings: ChimeinConfig;
  private comments: Array<Stored>;
  private readonly listeners: Array<() => void> = [];

  constructor(seed: Array<PublicComment>, user: UserConfig) {
    this.settings = resolveConfig(user);
    this.comments = seed.map((comment) => ({
      ...comment,
      status: "approved",
      private: false,
      deleted: false,
      token: null,
    }));
  }

  configure(patch: UserConfig): void {
    this.settings = resolveConfig({ ...this.settings, ...patch });
    this.changed();
  }

  config(): ChimeinConfig {
    return this.settings;
  }

  queue(): Array<QueueItem> {
    return this.comments
      .filter(
        (comment) =>
          !comment.deleted &&
          (comment.status === "pending" || (comment.private && comment.status === "approved")),
      )
      .map(({ id, name, body, status, private: secret }) => ({
        id,
        name,
        body,
        status,
        private: secret,
      }))
      .toReversed();
  }

  review(id: string, status: "approved" | "rejected"): void {
    const comment = this.comments.find((item) => item.id === id);
    if (comment) {
      comment.status = status;
      this.changed();
    }
  }

  subscribe(listener: () => void): void {
    this.listeners.push(listener);
  }

  private changed(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Approved public comments of a page, without the emptied ones nobody replies under. */
  private shown(page: string): Array<Stored> {
    const rows = this.comments.filter(
      (comment) => comment.page === page && comment.status === "approved" && !comment.private,
    );
    const needed = new Set<string>();
    for (const row of rows.toReversed()) {
      if (!row.deleted || needed.has(row.id)) {
        needed.add(row.id);
        if (row.parentId !== null) {
          needed.add(row.parentId);
        }
      }
    }
    return rows.filter((row) => needed.has(row.id));
  }

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const [, , resource, id, action] = url.pathname.split("/");
    if (resource === "status" && request.method === "GET") {
      return this.statuses((url.searchParams.get("ids") ?? "").split(","));
    }
    if (resource !== "comments") {
      return fail(404, "not_found", "Not found.");
    }
    if (!id) {
      return request.method === "POST"
        ? this.create(await request.text())
        : this.list(url.searchParams.get("page") ?? "");
    }
    if (action === "like") {
      return this.like(id, request.method === "POST" ? 1 : -1);
    }
    if (request.method === "DELETE") {
      return this.remove(id, request.headers.get("authorization") ?? "");
    }
    return fail(404, "not_found", "Not found.");
  }

  private list(page: string): Response {
    return json(200, {
      config: toPublicConfig(this.settings),
      comments: this.shown(page).map(toPublic),
    });
  }

  private statuses(wanted: Array<string>): Response {
    const statuses: Record<string, CommentStatus> = {};
    for (const comment of this.comments) {
      if (wanted.includes(comment.id)) {
        statuses[comment.id] = comment.status;
      }
    }
    return json(200, { statuses });
  }

  private create(text: string): Response {
    const { input: raw, locale, trap } = parseInput(text);
    const settings = localeSettings(this.settings, locale);
    const input = normalizeInput(raw, this.settings);
    const invalid = validateComment(input, this.settings, settings);
    if (invalid) {
      return fail(422, invalid.code, errorMessage(invalid, settings.strings), invalid.field);
    }
    let parent: Stored | undefined;
    if (input.replyTo !== null) {
      parent = this.shown(input.page).find(
        (comment) => comment.id === input.replyTo && !comment.deleted,
      );
      if (!parent) {
        const code = "parent_not_found";
        return fail(422, code, errorMessage({ code }, settings.strings));
      }
      // Past the deepest level a reply attaches to the nearest ancestor that still has room.
      while (parent.depth + 1 >= this.settings.maxDepth && parent.parentId !== null) {
        const above: string = parent.parentId;
        const ancestor = this.comments.find((comment) => comment.id === above);
        if (!ancestor) {
          break;
        }
        parent = ancestor;
      }
    }
    const comment: Stored = {
      id: newId(),
      page: input.page,
      parentId: parent?.id ?? null,
      replyToId: input.replyTo,
      depth: parent ? parent.depth + 1 : 0,
      name: input.name,
      body: input.body,
      likes: 0,
      createdAt: Date.now(),
      status: this.settings.premoderation ? "pending" : "approved",
      private: input.private,
      deleted: false,
      token: this.settings.selfDelete ? crypto.randomUUID() : null,
    };
    // Bots fill the hidden field. They get the same answer and nothing is stored.
    if (!trap) {
      this.comments.push(comment);
      this.changed();
    }
    const { token, deleted: _deleted, ...sent } = comment;
    return json(201, { comment: sent, ...(token === null ? null : { token }) });
  }

  private like(id: string, by: number): Response {
    const comment = this.comments.find((item) => item.id === id);
    if (!comment) {
      return fail(404, "not_found", "Not found.");
    }
    comment.likes = Math.max(0, comment.likes + by);
    return json(200, { likes: comment.likes });
  }

  private remove(id: string, authorization: string): Response {
    const comment = this.comments.find((item) => item.id === id && !item.deleted);
    if (!comment) {
      return fail(404, "not_found", "Not found.");
    }
    if (!this.settings.selfDelete) {
      return fail(403, "delete_disabled", "Deleting is turned off.");
    }
    if (comment.token === null || authorization !== `Bearer ${comment.token}`) {
      return fail(403, "forbidden", "This comment is not yours.");
    }
    const answered = this.comments.some((item) => item.parentId === id);
    if (answered) {
      comment.deleted = true;
    } else {
      this.comments = this.comments.filter((item) => item.id !== id);
    }
    this.changed();
    const kept = this.shown(comment.page).some((item) => item.id === id);
    return json(
      200,
      kept ? { id, removed: false, comment: toPublic(comment) } : { id, removed: true },
    );
  }
}

const servers = new Map<string, Server>();

function intercept(): void {
  const real = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const server = servers.get(new URL(request.url).origin);
    if (!server) {
      return real(input, init);
    }
    // A real Worker is a round trip away. Without a pause the busy state never shows.
    await new Promise((resolve) => {
      setTimeout(resolve, 220);
    });
    return server.handle(request);
  };
}

/** Starts an in-page Worker at the given origin. Requests to it never reach the network. */
export function startDemoServer(
  origin: string,
  seed: Array<PublicComment>,
  config: UserConfig = {},
): DemoServer {
  const running = servers.get(origin);
  if (running) {
    return running;
  }
  if (servers.size === 0) {
    intercept();
  }
  const server = new Server(seed, config);
  servers.set(origin, server);
  return server;
}
