import type { AdminComment, PublicComment, UserConfig } from "@chimein-js/core";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { createApp } from "../src/app.ts";
import type { Env } from "../src/app.ts";

const TOKEN = "test-admin-token";
const ORIGIN = "https://comments.example.com";

function client(config: UserConfig = {}, envPatch: Partial<Env> = {}) {
  const app = createApp({ rateLimit: false, ...config });
  const bindings = { ...(env as unknown as Env), ADMIN_TOKEN: TOKEN, ...envPatch };
  const call = async (
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const request = new Request(ORIGIN + path, {
      method,
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "203.0.113.1",
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const response = await app.fetch!(request as never, bindings, {} as never);
    const text = await response.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {
      // html responses stay as text
    }
    return { status: response.status, data, headers: response.headers };
  };
  const admin = (method: string, path: string, body?: unknown) =>
    call(method, path, body, { authorization: `Bearer ${TOKEN}` });
  const post = async (input: Record<string, unknown>) =>
    (await call("POST", "/api/comments", { page: "/post/", body: "hello world", ...input })).data
      .comment as PublicComment;
  const approve = async (id: string) =>
    (await admin("POST", `/admin/comments/${id}/approve`)).data.comment as AdminComment;
  const list = async (page = "/post/") =>
    (await call("GET", `/api/comments?page=${encodeURIComponent(page)}`)).data
      .comments as Array<PublicComment>;
  return { call, admin, post, approve, list };
}

beforeEach(async () => {
  const database = (env as unknown as Env).DB;
  await database.batch([
    database.prepare("DELETE FROM likes"),
    database.prepare("DELETE FROM comments"),
  ]);
});

describe("posting", () => {
  test("premoderation hides comments until they are approved", async () => {
    const api = client();
    const created = await api.call("POST", "/api/comments", {
      page: "/post/",
      body: "Nice article, thanks!",
      name: "  Ann  ",
      email: "Ann@Example.com",
    });
    expect(created.status).toBe(201);
    const comment = created.data.comment;
    expect(comment).toMatchObject({ status: "pending", name: "Ann", depth: 0, parentId: null });
    expect(comment.id).toMatch(/^[a-z0-9]{20}$/);
    expect(comment).not.toHaveProperty("email");

    expect(await api.list()).toEqual([]);
    expect((await api.call("GET", `/api/status?ids=${comment.id},nope`)).data.statuses).toEqual({
      [comment.id]: "pending",
    });

    const approved = await api.approve(comment.id);
    expect(approved).toMatchObject({ status: "approved", email: "ann@example.com" });
    const visible = await api.list();
    expect(visible).toHaveLength(1);
    expect(visible[0]).not.toHaveProperty("email");
    expect(visible[0]).not.toHaveProperty("status");
    expect(JSON.stringify(visible)).not.toContain("example.com");
  });

  test("without premoderation comments appear immediately", async () => {
    const api = client({ premoderation: false });
    const comment = await api.post({});
    expect(comment.status).toBe("approved");
    expect(await api.list()).toHaveLength(1);
  });

  test("rejected comments stay hidden but keep reporting their status", async () => {
    const api = client();
    const comment = await api.post({});
    await api.admin("POST", `/admin/comments/${comment.id}/reject`);
    expect(await api.list()).toEqual([]);
    expect((await api.call("GET", `/api/status?ids=${comment.id}`)).data.statuses).toEqual({
      [comment.id]: "rejected",
    });
    await api.admin("DELETE", `/admin/comments/${comment.id}`);
    expect((await api.call("GET", `/api/status?ids=${comment.id}`)).data.statuses).toEqual({});
  });

  test("the server enforces the rules", async () => {
    const api = client({ locales: { zh: { minWords: 4 } }, fields: { email: "required" } });
    const attempt = async (input: Record<string, unknown>) => {
      const response = await api.call("POST", "/api/comments", {
        page: "/post/",
        email: "a@b.co",
        ...input,
      });
      return [response.status, response.data.error?.code ?? "ok"];
    };
    expect(await attempt({ body: "hi" })).toEqual([422, "too_short"]);
    expect(await attempt({ body: "好" })).toEqual([422, "too_short"]);
    expect(await attempt({ body: "你好" })).toEqual([201, "ok"]);
    expect(await attempt({ body: "你好", locale: "zh-CN" })).toEqual([422, "too_short"]);
    expect(await attempt({ body: "你好世界", locale: "zh-CN" })).toEqual([201, "ok"]);
    expect(await attempt({ body: "hi there", email: "" })).toEqual([422, "email_required"]);
    expect(await attempt({ body: "hi there", email: "nope" })).toEqual([422, "email_invalid"]);
    expect(await attempt({ body: "hi there", page: "" })).toEqual([422, "page_required"]);
    const localized = await api.call("POST", "/api/comments", {
      page: "/post/",
      body: "好",
      locale: "zh",
    });
    expect(localized.data.error).toMatchObject({
      message: "至少需要 4 个字。",
      field: "body",
      n: 4,
    });
    expect((await api.call("POST", "/api/comments", "nope")).status).toBe(400);
  });

  test("hidden fields are never stored", async () => {
    const api = client({ fields: { name: "hidden", email: "hidden" } });
    const comment = await api.post({ name: "Eve", email: "eve@example.com" });
    const stored = (await api.admin("GET", `/admin/comments/${comment.id}`)).data.comment;
    expect(stored).toMatchObject({ name: null, email: null });
  });

  test("the honeypot swallows bots without storing anything", async () => {
    const api = client();
    const response = await api.call("POST", "/api/comments", {
      page: "/post/",
      body: "buy cheap things",
      website: "https://spam.example",
    });
    expect(response.status).toBe(201);
    expect((await api.admin("GET", "/admin/stats")).data).toMatchObject({ pending: 0 });
  });
});

describe("replies", () => {
  test("nest up to maxDepth and then flatten", async () => {
    const api = client({ premoderation: false });
    const a = await api.post({});
    const b = await api.post({ replyTo: a.id });
    const c = await api.post({ replyTo: b.id });
    const d = await api.post({ replyTo: c.id });
    const e = await api.post({ replyTo: d.id });
    expect([a, b, c, d, e].map((comment) => comment.depth)).toEqual([0, 1, 2, 2, 2]);
    expect(c.parentId).toBe(b.id);
    expect(d).toMatchObject({ parentId: b.id, replyToId: c.id });
    expect(e).toMatchObject({ parentId: b.id, replyToId: d.id });
  });

  test("maxDepth is configurable and 1 turns replies off", async () => {
    const two = client({ premoderation: false, maxDepth: 2 });
    const a = await two.post({});
    const b = await two.post({ replyTo: a.id });
    const c = await two.post({ replyTo: b.id });
    expect([b.depth, c.depth, c.parentId]).toEqual([1, 1, a.id]);

    const off = client({ premoderation: false, maxDepth: 1 });
    const response = await off.call("POST", "/api/comments", {
      page: "/post/",
      body: "hi there",
      replyTo: a.id,
    });
    expect(response.data.error.code).toBe("replies_disabled");
  });

  test("only approved comments on the same page can be replied to", async () => {
    const api = client();
    const pending = await api.post({});
    const reply = (replyTo: string, page = "/post/") =>
      api.call("POST", "/api/comments", { page, body: "hi there", replyTo });
    expect((await reply(pending.id)).data.error.code).toBe("parent_not_found");
    expect((await reply("missing")).data.error.code).toBe("parent_not_found");
    await api.approve(pending.id);
    expect((await reply(pending.id, "/other/")).data.error.code).toBe("parent_not_found");
    expect((await reply(pending.id)).status).toBe(201);
  });

  test("replies below an unapproved comment are not served", async () => {
    const api = client({ premoderation: false });
    const a = await api.post({});
    await api.post({ replyTo: a.id });
    await api.admin("POST", `/admin/comments/${a.id}/reject`);
    expect(await api.list()).toEqual([]);
    expect((await api.call("GET", "/api/export")).data.pages).toEqual({});
  });

  test("deleting removes the whole subtree", async () => {
    const api = client({ premoderation: false });
    const a = await api.post({});
    const b = await api.post({ replyTo: a.id });
    await api.post({ replyTo: b.id });
    await api.call("POST", `/api/comments/${b.id}/like`);
    expect((await api.admin("DELETE", `/admin/comments/${a.id}`)).data).toEqual({ deleted: 3 });
    expect((await api.admin("GET", "/admin/stats")).data).toMatchObject({ approved: 0, pages: 0 });
    expect((await api.admin("DELETE", `/admin/comments/${a.id}`)).status).toBe(404);
  });
});

describe("likes", () => {
  test("one like per visitor, removable", async () => {
    const api = client({ premoderation: false });
    const a = await api.post({});
    const likeFrom = (ip: string, method = "POST") =>
      api.call(method, `/api/comments/${a.id}/like`, undefined, { "cf-connecting-ip": ip });
    expect((await likeFrom("198.51.100.1")).data).toEqual({ id: a.id, likes: 1, liked: true });
    expect((await likeFrom("198.51.100.1")).data.likes).toBe(1);
    expect((await likeFrom("198.51.100.2")).data.likes).toBe(2);
    expect((await likeFrom("198.51.100.1", "DELETE")).data).toEqual({
      id: a.id,
      likes: 1,
      liked: false,
    });
    expect((await api.list())[0].likes).toBe(1);
  });

  test("pending comments cannot be liked and likes can be turned off", async () => {
    const api = client();
    const pending = await api.post({});
    expect((await api.call("POST", `/api/comments/${pending.id}/like`)).status).toBe(404);
    const off = client({ likes: false });
    const response = await off.call("POST", `/api/comments/${pending.id}/like`);
    expect(response.data.error.code).toBe("likes_disabled");
  });
});

describe("rate limiting", () => {
  const limiter = (success: boolean) => {
    const keys: Array<string> = [];
    return {
      keys,
      binding: {
        limit: async ({ key }: { key: string }) => (keys.push(key), { success }),
      },
    };
  };

  test("uses the binding when enabled", async () => {
    const blocked = limiter(false);
    const api = client({ rateLimit: true }, { RATE_LIMITER: blocked.binding });
    const response = await api.call("POST", "/api/comments", { page: "/post/", body: "hi there" });
    expect(response.status).toBe(429);
    expect(response.data.error.code).toBe("rate_limited");
    expect(blocked.keys[0]).toMatch(/^post:[0-9a-f]{32}$/);
    expect(blocked.keys[0]).not.toContain("203.0.113.1");
  });

  test("can be turned off in the config and tolerates a missing binding", async () => {
    const blocked = limiter(false);
    const off = client({ rateLimit: false }, { RATE_LIMITER: blocked.binding });
    expect(
      (await off.call("POST", "/api/comments", { page: "/post/", body: "hi there" })).status,
    ).toBe(201);
    expect(blocked.keys).toEqual([]);
    const unbound = client({ rateLimit: true }, { RATE_LIMITER: undefined });
    expect(
      (await unbound.call("POST", "/api/comments", { page: "/post/", body: "hi there" })).status,
    ).toBe(201);
  });

  test("the real binding from wrangler.jsonc works", async () => {
    const api = client({ rateLimit: true });
    expect(
      (await api.call("POST", "/api/comments", { page: "/post/", body: "hi there" })).status,
    ).toBe(201);
  });
});

describe("build time rendering", () => {
  test("html fragment and export only contain approved comments", async () => {
    const api = client();
    const shown = await api.post({ name: "Ann", body: "Visible <b>comment</b>" });
    await api.approve(shown.id);
    await api.post({ name: "Bob", body: "Hidden comment" });
    await api.approve((await api.post({ page: "/other/", body: "Elsewhere entirely" })).id);

    const html = (
      await api.call("GET", "/api/comments.html?page=/post/&locale=zh&theme=thread&palette=dracula")
    ).data as string;
    expect(html).toContain(`id="chimein-${shown.id}"`);
    expect(html).toContain("Visible &lt;b&gt;comment&lt;/b&gt;");
    expect(html).toContain(`data-api="${ORIGIN}"`);
    expect(html).toContain('data-chimein-theme="thread"');
    expect(html).toContain('data-chimein-palette="dracula"');
    expect(html).toContain("发表评论");
    expect(html).not.toContain("Hidden comment");

    const exported = (await api.call("GET", "/api/export?html=1")).data;
    expect(Object.keys(exported.pages).sort()).toEqual(["/other/", "/post/"]);
    expect(exported.pages["/post/"].comments).toHaveLength(1);
    expect(exported.pages["/post/"].html).toContain("Visible");
    expect(exported.empty).toContain('data-page="__CHIMEIN_PAGE__"');
    expect(exported.config).not.toHaveProperty("allowedOrigins");
    expect(JSON.stringify(exported)).not.toContain("Hidden comment");
    expect((await api.call("GET", "/api/export")).data.pages["/post/"]).not.toHaveProperty("html");
  });
});

describe("admin", () => {
  test("requires the token", async () => {
    const api = client();
    expect((await api.call("GET", "/admin/stats")).status).toBe(401);
    expect(
      (await api.call("GET", "/admin/stats", undefined, { authorization: "Bearer wrong" })).status,
    ).toBe(401);
    expect((await api.admin("GET", "/admin/stats")).status).toBe(200);
    const unset = client({}, { ADMIN_TOKEN: undefined });
    expect(
      (await unset.call("GET", "/admin/stats", undefined, { authorization: "Bearer " })).status,
    ).toBe(503);
  });

  test("lists, filters and pages", async () => {
    const api = client();
    const first = await api.post({ body: "first comment" });
    await api.post({ body: "second comment" });
    await api.post({ page: "/other/", body: "third comment" });
    await api.approve(first.id);

    const pending = (await api.admin("GET", "/admin/comments")).data;
    expect(pending.total).toBe(2);
    expect(pending.comments.map((comment: AdminComment) => comment.body)).toEqual([
      "third comment",
      "second comment",
    ]);
    expect(
      (await api.admin("GET", "/admin/comments?status=all&limit=1&offset=1")).data,
    ).toMatchObject({
      total: 3,
      comments: [{ body: "second comment" }],
    });
    expect((await api.admin("GET", "/admin/comments?status=all&page=/other/")).data.total).toBe(1);
    expect((await api.admin("GET", "/admin/comments?status=bogus")).status).toBe(400);
    expect((await api.admin("GET", "/admin/stats")).data).toEqual({
      pending: 2,
      approved: 1,
      rejected: 0,
      pages: 2,
    });
    expect((await api.admin("GET", "/admin/config")).data.config).toMatchObject({
      premoderation: true,
      maxDepth: 3,
    });
    expect((await api.admin("POST", "/admin/comments/missing/approve")).status).toBe(404);
  });
});

describe("http", () => {
  test("cors", async () => {
    const open = client();
    expect(
      (await open.call("OPTIONS", "/api/comments")).headers.get("access-control-allow-origin"),
    ).toBe("*");
    const locked = client({ allowedOrigins: ["https://blog.example"] });
    const allowed = await locked.call("GET", "/api/comments?page=/a/", undefined, {
      origin: "https://blog.example",
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://blog.example");
    const denied = await locked.call("GET", "/api/comments?page=/a/", undefined, {
      origin: "https://evil.example",
    });
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("unknown routes and methods", async () => {
    const api = client();
    expect((await api.call("GET", "/nope")).status).toBe(404);
    expect((await api.call("DELETE", "/api/comments")).status).toBe(405);
    expect((await api.call("GET", "/api/comments")).data.error.code).toBe("page_required");
  });
});
