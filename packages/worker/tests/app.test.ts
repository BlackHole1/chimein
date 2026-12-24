import type { AdminComment, AdminReport, PublicComment, UserConfig } from "@chimein-js/core";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { createApp } from "../src/app.ts";
import type { Env } from "../src/app.ts";
import { reportDays } from "../src/days.ts";
import * as db from "../src/db.ts";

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

describe("deleting your own comment", () => {
  type Api = ReturnType<typeof client>;
  const send = async (api: Api, input: Record<string, unknown> = {}) =>
    (await api.call("POST", "/api/comments", { page: "/post/", body: "hello world", ...input }))
      .data as { comment: PublicComment; token?: string };
  const remove = (api: Api, id: string, token?: string) =>
    api.call(
      "DELETE",
      `/api/comments/${id}`,
      undefined,
      token === undefined ? {} : { authorization: `Bearer ${token}` },
    );

  test("the token that comes with a post deletes that comment and no other", async () => {
    const api = client({ premoderation: false });
    const a = await send(api);
    const b = await send(api);
    expect(a.token).toMatch(/^[a-z0-9]{40}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.comment).not.toHaveProperty("token");

    expect((await remove(api, b.comment.id, a.token)).data.error.code).toBe("forbidden");
    expect((await remove(api, a.comment.id)).status).toBe(403);
    expect((await remove(api, a.comment.id, "")).status).toBe(403);
    expect((await remove(api, "missing", a.token)).status).toBe(404);
    expect(await api.list()).toHaveLength(2);

    expect((await remove(api, a.comment.id, a.token)).data).toEqual({
      id: a.comment.id,
      removed: true,
    });
    expect((await api.list()).map((comment) => comment.id)).toEqual([b.comment.id]);
    expect((await remove(api, a.comment.id, a.token)).status).toBe(404);
  });

  test("only a hash of the token is stored and no answer carries it", async () => {
    const api = client();
    const { comment, token } = await send(api);
    const stored = await (env as unknown as Env).DB.prepare(
      "SELECT delete_hash FROM comments WHERE id = ?",
    )
      .bind(comment.id)
      .first<{ delete_hash: string }>();
    expect(stored?.delete_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored?.delete_hash).not.toContain(token);
    const everything = JSON.stringify([
      (await api.admin("GET", `/admin/comments/${comment.id}`)).data,
      (await api.admin("GET", "/admin/comments?status=all")).data,
      (await api.call("GET", `/api/status?ids=${comment.id}`)).data,
    ]);
    expect(everything).not.toContain(token);
    expect(everything).not.toContain(stored?.delete_hash);
    // A comment that is still waiting for approval can be taken back as well.
    expect((await remove(api, comment.id, token)).data.removed).toBe(true);
    expect((await api.admin("GET", "/admin/stats")).data.pending).toBe(0);
  });

  test("a comment with replies leaves an empty placeholder and the replies stay", async () => {
    const api = client({ premoderation: false });
    const a = await send(api, { name: "Ann", email: "ann@example.com", body: "my words" });
    const b = await send(api, { replyTo: a.comment.id, body: "an answer" });
    await api.call("POST", `/api/comments/${a.comment.id}/like`);

    const gone = (await remove(api, a.comment.id, a.token)).data;
    expect(gone).toMatchObject({
      id: a.comment.id,
      removed: false,
      comment: { id: a.comment.id, deleted: true, body: "", name: null, likes: 0 },
    });
    const listed = await api.list();
    expect(listed.map((comment) => [comment.id, comment.deleted ?? false])).toEqual([
      [a.comment.id, true],
      [b.comment.id, false],
    ]);
    expect(JSON.stringify((await api.call("GET", "/api/export?html=1")).data)).not.toContain(
      "my words",
    );
    expect((await api.admin("GET", `/admin/comments/${a.comment.id}`)).data.comment).toMatchObject({
      deleted: true,
      email: null,
      body: "",
    });
    // The placeholder is not a comment anymore: no second deletion, no likes, no new replies.
    expect((await remove(api, a.comment.id, a.token)).status).toBe(403);
    expect((await api.call("POST", `/api/comments/${a.comment.id}/like`)).status).toBe(404);
    const reply = await api.call("POST", "/api/comments", {
      page: "/post/",
      body: "too late now",
      replyTo: a.comment.id,
    });
    expect(reply.data.error.code).toBe("parent_not_found");
    // The reply is still its author's to delete, and then nothing holds the placeholder's place open.
    expect((await remove(api, b.comment.id, b.token)).data.removed).toBe(true);
    expect(await api.list()).toEqual([]);
    expect((await api.admin("GET", "/admin/comments?status=all")).data.total).toBe(0);
  });

  test("an emptied comment goes when its last reply does, all the way up", async () => {
    const api = client({ premoderation: false });
    const a = await send(api);
    const b = await send(api, { replyTo: a.comment.id });
    const c = await send(api, { replyTo: b.comment.id });
    const other = await send(api, { body: "an unrelated comment" });
    expect((await remove(api, a.comment.id, a.token)).data.removed).toBe(false);
    expect((await remove(api, b.comment.id, b.token)).data.removed).toBe(false);
    expect((await api.list()).map((comment) => comment.deleted ?? false)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    // The moderator removes the last real reply: both empty places above it go as well.
    expect((await api.admin("DELETE", `/admin/comments/${c.comment.id}`)).data).toEqual({
      deleted: 1,
    });
    expect((await api.list()).map((comment) => comment.id)).toEqual([other.comment.id]);
    expect((await api.admin("GET", "/admin/comments?status=all")).data.total).toBe(1);
  });

  test("no place is kept in public for replies nobody can see", async () => {
    const api = client({ premoderation: false, privateComments: true });
    const a = await send(api);
    const secret = await send(api, { replyTo: a.comment.id, private: true });
    const b = await send(api, { replyTo: a.comment.id, body: "a reply to reject" });
    await api.admin("POST", `/admin/comments/${b.comment.id}/reject`);
    // To its author the comment is simply gone, though the row stays for the two replies.
    expect((await remove(api, a.comment.id, a.token)).data).toEqual({
      id: a.comment.id,
      removed: true,
    });
    expect(await api.list()).toEqual([]);
    expect((await api.call("GET", "/api/export")).data.pages).toEqual({});
    expect((await api.admin("GET", `/admin/comments/${secret.comment.id}`)).status).toBe(200);
    // Approved again, the reply brings the empty place back with it.
    await api.approve(b.comment.id);
    expect((await api.list()).map((comment) => [comment.id, comment.deleted ?? false])).toEqual([
      [a.comment.id, true],
      [b.comment.id, false],
    ]);
  });

  test("turned off in the Worker config: no token, and a valid one is refused", async () => {
    const on = client({ premoderation: false });
    const a = await send(on);
    const off = client({ premoderation: false, selfDelete: false });
    expect((await remove(off, a.comment.id, a.token)).data.error.code).toBe("delete_disabled");
    expect(await off.list()).toHaveLength(1);
    expect(await send(off)).not.toHaveProperty("token");
    const html = (await off.call("GET", "/api/comments.html?page=/post/")).data as string;
    expect(html).not.toContain('data-action="delete"');
    expect((await on.call("GET", "/api/comments.html?page=/post/")).data).toContain(
      'data-action="delete" hidden',
    );
    // Bots get a token as well, so the honeypot looks like any other post.
    expect((await send(on, { website: "https://spam.example" })).token).toMatch(/^[a-z0-9]{40}$/);
    expect(await send(off, { website: "https://spam.example" })).not.toHaveProperty("token");
  });
});

describe("private comments", () => {
  const SECRET = "for your eyes only";

  test("refused unless the setting is on", async () => {
    const api = client({ premoderation: false });
    const response = await api.call("POST", "/api/comments", {
      page: "/post/",
      body: SECRET,
      private: true,
    });
    expect(response.status).toBe(422);
    expect(response.data.error.code).toBe("private_disabled");
    expect((await api.admin("GET", "/admin/comments?status=all")).data.total).toBe(0);
  });

  test("never public, whatever the status", async () => {
    const api = client({ premoderation: false, privateComments: true });
    const open = await api.post({ body: "public words" });
    const secret = await api.post({ body: SECRET, private: true });
    expect(secret).toMatchObject({ private: true, status: "approved" });
    expect(open).not.toHaveProperty("private");

    expect((await api.list()).map((comment) => comment.id)).toEqual([open.id]);
    expect((await api.call("GET", "/api/comments.html?page=/post/")).data).not.toContain(SECRET);
    expect(JSON.stringify((await api.call("GET", "/api/export?html=1")).data)).not.toContain(
      SECRET,
    );
    expect((await api.call("POST", `/api/comments/${secret.id}/like`)).status).toBe(404);
    const reply = await api.call("POST", "/api/comments", {
      page: "/post/",
      body: "an answer",
      replyTo: secret.id,
    });
    expect(reply.data.error.code).toBe("parent_not_found");
    // Its author can still follow it by id.
    expect((await api.call("GET", `/api/status?ids=${secret.id}`)).data.statuses).toEqual({
      [secret.id]: "approved",
    });

    expect((await api.admin("GET", `/admin/comments/${secret.id}`)).data.comment).toMatchObject({
      private: true,
      body: SECRET,
    });
    const onlyPrivate = (await api.admin("GET", "/admin/comments?status=all&private=1")).data;
    expect(onlyPrivate.comments.map((comment: AdminComment) => comment.id)).toEqual([secret.id]);
    expect((await api.admin("GET", "/admin/stats")).data).toMatchObject({
      approved: 2,
      private: 1,
    });
  });

  test("with premoderation it waits in the queue, and approving it does not publish it", async () => {
    const api = client({ privateComments: true });
    const secret = await api.post({ body: SECRET, private: true });
    expect(secret.status).toBe("pending");
    expect((await api.admin("GET", "/admin/comments")).data.comments[0]).toMatchObject({
      id: secret.id,
      private: true,
    });
    expect((await api.approve(secret.id)).status).toBe("approved");
    expect(await api.list()).toEqual([]);
    expect((await api.call("GET", "/api/export")).data.pages).toEqual({});
  });

  test("a private reply to a public comment stays out of the thread", async () => {
    const api = client({ premoderation: false, privateComments: true });
    const open = await api.post({ body: "public words" });
    await api.post({ body: SECRET, private: true, replyTo: open.id });
    expect((await api.list()).map((comment) => comment.id)).toEqual([open.id]);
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

    const fragment = await api.call(
      "GET",
      "/api/comments.html?page=/post/&locale=zh&theme=thread&palette=dracula",
    );
    expect(fragment.headers.get("content-security-policy")).toBe("sandbox");
    const html = fragment.data as string;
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

  test("the credit is in the config and in the HTML, or in neither", async () => {
    for (const credit of [true, false]) {
      const api = client({ credit });
      const { config, empty } = (await api.call("GET", "/api/export?html=1")).data;
      expect(config.credit).toBe(credit);
      expect((empty as string).includes("chimein-credit")).toBe(credit);
    }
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

  test("adds what the replies answer and how much each page holds, when asked", async () => {
    const api = client();
    const parent = await api.post({ body: "the question" });
    await api.approve(parent.id);
    await api.post({ body: "the answer", replyTo: parent.id });
    await api.post({ body: "one more" });
    await api.post({ page: "/other/", body: "somewhere else" });

    const plain = (await api.admin("GET", "/admin/comments")).data;
    expect(Object.keys(plain).sort()).toEqual(["comments", "total"]);

    const ask = async (query: string) =>
      (await api.admin("GET", `/admin/comments?context=1&${query}`)).data;
    const pending = await ask("status=pending");
    expect(pending.parents).toMatchObject([{ body: "the question", status: "approved" }]);
    expect(pending.pages).toEqual([
      { page: "/other/", comments: 1 },
      { page: "/post/", comments: 2 },
    ]);
    // Only the pages in this part of the list, each with everything that matches.
    expect((await ask("status=all&limit=1&offset=1")).pages).toEqual([
      { page: "/post/", comments: 3 },
    ]);
    expect(await ask("status=rejected")).toEqual({
      comments: [],
      total: 0,
      parents: [],
      pages: [],
    });
  });

  test("a comment posted meanwhile does not part the list from what surrounds it", async () => {
    const api = client();
    const parent = await api.post({ body: "the question" });
    await api.approve(parent.id);
    await api.post({ body: "the answer", replyTo: parent.id });

    const database = (env as unknown as Env).DB;
    // After every batch, and before the next one, somebody posts.
    let last: Promise<unknown> = Promise.resolve();
    const busy = {
      prepare: (query: string) => database.prepare(query),
      batch: async (queries: Array<D1PreparedStatement>) => {
        const mine = last.then(async () => database.batch(queries));
        last = mine.then(async () => api.post({ page: "/other/", body: "posted meanwhile" }));
        const results = await mine;
        await last;
        return results;
      },
    } as unknown as D1Database;
    const { data } = await client({}, { DB: busy }).admin(
      "GET",
      "/admin/comments?context=1&limit=1",
    );
    expect(data.comments).toMatchObject([{ body: "the answer" }]);
    expect(data.parents).toMatchObject([{ body: "the question" }]);
    expect(data.pages).toEqual([{ page: "/post/", comments: 1 }]);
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
      private: 0,
      pages: 2,
    });
    expect((await api.admin("GET", "/admin/config")).data.config).toMatchObject({
      premoderation: true,
      maxDepth: 3,
    });
    expect((await api.admin("POST", "/admin/comments/missing/approve")).status).toBe(404);
  });
});

describe("report", () => {
  const at = async (iso: string, page: string, patch: Record<string, unknown> = {}) => {
    const created = await client().post({ page, ...patch });
    await (env as unknown as Env).DB.prepare("UPDATE comments SET created_at = ? WHERE id = ?")
      .bind(Date.parse(iso), created.id)
      .run();
    return created;
  };

  test("needs the token and valid parameters", async () => {
    const api = client();
    expect((await api.call("GET", "/admin/report")).status).toBe(401);
    expect((await api.admin("GET", "/admin/report?days=0")).status).toBe(400);
    expect((await api.admin("GET", "/admin/report?days=9999")).status).toBe(400);
    const zone = await api.admin("GET", "/admin/report?tz=Mars/Olympus");
    expect(zone.status).toBe(400);
    expect(zone.data.error.message).toContain("time zone");
  });

  test("counts what arrived per day, with quiet days", async () => {
    const api = client();
    const parent = await api.post({ page: "/a/" });
    await api.approve(parent.id);
    await api.post({ page: "/a/", replyTo: parent.id });
    const spam = await api.post({ page: "/b/" });
    await api.admin("POST", `/admin/comments/${spam.id}/reject`);
    await api.call("POST", `/api/comments/${parent.id}/like`);
    await at("2020-01-01T00:00:00Z", "/old/");

    const report = (await api.admin("GET", "/admin/report?days=7")).data as AdminReport;
    expect(report.timeZone).toBe("UTC");
    expect(report.days).toHaveLength(7);
    expect(report.days.at(-1)).toEqual({
      day: new Date().toISOString().slice(0, 10),
      pending: 1,
      approved: 1,
      rejected: 1,
    });
    expect(report.days[0]).toMatchObject({ pending: 0, approved: 0, rejected: 0 });
    expect(report).toMatchObject({
      replies: 1,
      likes: 1,
      pages: [
        { page: "/a/", comments: 2 },
        { page: "/b/", comments: 1 },
      ],
    });
  });

  test("starts a day at midnight in the time zone asked for", async () => {
    const database = (env as unknown as Env).DB;
    // 23:50 on the 9th in UTC is 07:50 on the 10th in Shanghai.
    await at("2026-03-09T23:50:00Z", "/a/");
    // The last quarter hour before midnight and the first one after it, in Kathmandu (+05:45).
    await at("2026-03-09T18:14:59Z", "/a/");
    await at("2026-03-09T18:15:00Z", "/a/");
    const now = Date.parse("2026-03-10T12:00:00Z");
    const totals = async (timeZone: string) =>
      (await db.report(database, 2, timeZone, now)).days.map((day) => [day.day, day.pending]);
    expect(await totals("UTC")).toEqual([
      ["2026-03-09", 3],
      ["2026-03-10", 0],
    ]);
    expect(await totals("Asia/Shanghai")).toEqual([
      ["2026-03-09", 0],
      ["2026-03-10", 3],
    ]);
    expect(await totals("Asia/Kathmandu")).toEqual([
      ["2026-03-09", 1],
      ["2026-03-10", 2],
    ]);
  });

  test("ends when it was asked for, in every figure", async () => {
    const api = client();
    const { id } = await api.post({ page: "/a/" });
    await api.approve(id);
    await api.call("POST", `/api/comments/${id}/like`);
    const database = (env as unknown as Env).DB;
    const figures = async (now: number) => {
      const { days, pages, likes } = await db.report(database, 1, "UTC", now);
      return { approved: days[0]?.approved, pages: pages.length, likes };
    };
    const now = Date.now();
    expect(await figures(now)).toEqual({ approved: 1, pages: 1, likes: 1 });
    expect(await figures(now - 60_000)).toEqual({ approved: 0, pages: 0, likes: 0 });
  });

  test("leaves out the empty place of a deleted comment", async () => {
    const api = client();
    const posted = (await api.call("POST", "/api/comments", { page: "/a/", body: "hello world" }))
      .data;
    await api.approve(posted.comment.id);
    await api.post({ page: "/a/", replyTo: posted.comment.id });
    await api.call("DELETE", `/api/comments/${posted.comment.id}`, undefined, {
      authorization: `Bearer ${posted.token}`,
    });
    const report = (await api.admin("GET", "/admin/report?days=1")).data as AdminReport;
    expect(report.pages).toEqual([{ page: "/a/", comments: 1 }]);
    expect(report.days[0]).toMatchObject({ approved: 0, pending: 1 });
  });
});

describe("report days", () => {
  test("keeps one entry per calendar day across a clock change", () => {
    // Berlin goes to summer time on 2026-03-29, so that day has 23 hours.
    const { since, list, dayOf } = reportDays(3, "Europe/Berlin", Date.parse("2026-03-30T10:00Z"));
    expect(list).toEqual(["2026-03-28", "2026-03-29", "2026-03-30"]);
    expect(new Date(since).toISOString()).toBe("2026-03-27T23:00:00.000Z");
    expect(dayOf(Date.parse("2026-03-29T21:59:59Z"))).toBe("2026-03-29");
    expect(dayOf(Date.parse("2026-03-29T22:00:00Z"))).toBe("2026-03-30");
  });

  test("finds midnight at both ends of the map", () => {
    const now = Date.parse("2026-06-15T12:00:00Z");
    expect(new Date(reportDays(1, "Pacific/Kiritimati", now).since).toISOString()).toBe(
      "2026-06-15T10:00:00.000Z",
    );
    expect(new Date(reportDays(1, "Pacific/Pago_Pago", now).since).toISOString()).toBe(
      "2026-06-15T11:00:00.000Z",
    );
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
