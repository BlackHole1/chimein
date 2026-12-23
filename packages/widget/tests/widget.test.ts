import { renderSection, resolveConfig, toPublicConfig } from "@chimein-js/core";
import type { PublicComment, UserConfig } from "@chimein-js/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { mount } from "../src/index.ts";

const API = "https://comments.test";
const PAGE = "/post/";
const KEY = `chimein:${API}`;

const comment = (id: string, patch: Partial<PublicComment> = {}): PublicComment => ({
  id,
  page: PAGE,
  parentId: null,
  replyToId: null,
  depth: 0,
  name: "Ann",
  body: `comment ${id}`,
  likes: 0,
  createdAt: 1_700_000_000_000 + id.charCodeAt(0),
  ...patch,
});

interface Server {
  config: ReturnType<typeof toPublicConfig>;
  comments: Array<PublicComment>;
  statuses: Record<string, string>;
  calls: Array<{ method: string; path: string; body?: any }>;
  /** The Authorization header of every call, in the same order as calls. */
  auth: Array<string | null>;
  respond?: (
    method: string,
    path: string,
    body: any,
  ) => { status: number; data: unknown } | undefined;
}

let server: Server;

function setup(userConfig: UserConfig = {}, baked: Array<PublicComment> | null = []): HTMLElement {
  server.config = toPublicConfig(resolveConfig({ defaultLocale: "en", ...userConfig }));
  document.body.innerHTML =
    baked === null
      ? `<section data-chimein data-api="${API}" data-page="${PAGE}"></section>`
      : renderSection({ config: server.config, comments: baked }, { page: PAGE, api: API });
  const el = document.querySelector<HTMLElement>("[data-chimein]")!;
  mount(el);
  return el;
}

const settle = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

function submit(el: HTMLElement, body: string, form = "form:not([data-reply-to])") {
  const node = el.querySelector<HTMLFormElement>(form)!;
  node.querySelector("textarea")!.value = body;
  node.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  return node;
}

const texts = (el: HTMLElement) =>
  Array.from(
    el.querySelectorAll(".chimein-comment"),
    (li) =>
      `${li.getAttribute("data-status") ?? "public"}:${li.querySelector(".chimein-text")!.textContent}`,
  );

beforeEach(() => {
  localStorage.clear();
  server = {
    config: toPublicConfig(resolveConfig()),
    comments: [],
    statuses: {},
    calls: [],
    auth: [],
  };
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    server.calls.push({ method, path: url.pathname + url.search, body });
    server.auth.push(new Headers(init.headers).get("authorization"));
    const custom = server.respond?.(method, url.pathname, body);
    if (custom) {
      return Response.json(custom.data, { status: custom.status });
    }
    if (url.pathname === "/api/comments" && method === "GET") {
      return Response.json({ page: PAGE, config: server.config, comments: server.comments });
    }
    if (url.pathname === "/api/status") {
      return Response.json({ statuses: server.statuses });
    }
    if (url.pathname === "/api/comments" && method === "POST") {
      const status = server.config.premoderation ? "pending" : "approved";
      const created = comment("n", { body: body.body, name: body.name, status: status as never });
      if (body.replyTo) {
        Object.assign(created, { parentId: body.replyTo, replyToId: body.replyTo, depth: 1 });
      }
      if (body.private) {
        created.private = true;
      }
      const answer = server.config.selfDelete
        ? { comment: created, token: "tok-n" }
        : { comment: created };
      return Response.json(answer, { status: 201 });
    }
    if (method === "DELETE" && /^\/api\/comments\/\w+$/.test(url.pathname)) {
      return Response.json({ id: url.pathname.split("/").pop(), removed: true });
    }
    if (url.pathname.endsWith("/like")) {
      return Response.json({ likes: method === "POST" ? 5 : 4, liked: method === "POST" });
    }
    return Response.json({ error: { code: "not_found", message: "Not found." } }, { status: 404 });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("rendering", () => {
  test("fills an empty shell", async () => {
    server.comments = [comment("a")];
    const el = setup({}, null);
    await settle();
    expect(texts(el)).toEqual(["public:comment a"]);
    expect(el.querySelector("form textarea")).not.toBeNull();
    expect(el.classList.contains("chimein")).toBe(true);
  });

  test("adds comments that are newer than the baked HTML and keeps a draft", async () => {
    server.comments = [comment("a"), comment("b")];
    const el = setup({}, [comment("a")]);
    el.querySelector<HTMLTextAreaElement>("textarea")!.value = "half written";
    await settle();
    expect(texts(el)).toEqual(["public:comment a", "public:comment b"]);
    expect(el.querySelector("[data-chimein-count]")!.textContent).toBe("2");
    expect(el.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("half written");
  });

  test("rebuilds the form when the server config changed after the build", async () => {
    const stale = toPublicConfig(resolveConfig({ defaultLocale: "en" }));
    server.config = toPublicConfig(
      resolveConfig({ defaultLocale: "en", fields: { email: "hidden" } }),
    );
    document.body.innerHTML = renderSection(
      { config: stale, comments: [] },
      { page: PAGE, api: API },
    );
    const el = document.querySelector<HTMLElement>("[data-chimein]")!;
    expect(el.querySelector('input[name="email"]')).not.toBeNull();
    mount(el);
    await settle();
    expect(el.querySelector('input[name="email"]')).toBeNull();
    expect(el.querySelector('input[name="name"]')).not.toBeNull();
  });
});

describe("credit", () => {
  const credits = (el: HTMLElement) => el.querySelectorAll(".chimein-credit").length;

  test.each([
    ["comment", "form:not([data-reply-to])", ".chimein-list > #chimein-n"],
    ["reply", "form[data-reply-to]", "#chimein-a > .chimein-replies > #chimein-n"],
  ])("stays last and alone after a new %s", async (_kind, form, added) => {
    server.comments = [comment("a")];
    const el = setup({ premoderation: false });
    await settle();
    el.querySelector<HTMLElement>('[data-action="reply"]')!.click();
    submit(el, "hello there", form);
    await settle();
    expect(el.querySelector(added)).not.toBeNull();
    expect(credits(el)).toBe(1);
    expect(el.lastElementChild!.className).toBe("chimein-credit");
  });

  test("leaves a page that was built with it once the Worker turns it off", async () => {
    document.body.innerHTML = renderSection(
      { config: toPublicConfig(resolveConfig()), comments: [] },
      { page: PAGE, api: API },
    );
    server.config = toPublicConfig(resolveConfig({ credit: false }));
    const el = document.querySelector<HTMLElement>("[data-chimein]")!;
    expect(credits(el)).toBe(1);
    mount(el);
    await settle();
    expect(credits(el)).toBe(0);
  });
});

describe("posting", () => {
  test("validates in the browser before sending", async () => {
    const el = setup();
    await settle();
    const form = submit(el, "hi");
    await settle();
    const error = form.querySelector<HTMLElement>(".chimein-error")!;
    expect(error.hidden).toBe(false);
    expect(error.textContent).toBe("Please write at least 2 words.");
    expect(form.querySelector("textarea")!.getAttribute("aria-invalid")).toBe("true");
    expect(server.calls.some((call) => call.method === "POST")).toBe(false);

    form.querySelector("textarea")!.dispatchEvent(new Event("input", { bubbles: true }));
    expect(error.hidden).toBe(true);
  });

  test("a pending comment is shown only from localStorage and follows its status", async () => {
    const el = setup();
    await settle();
    submit(el, "hello there");
    await settle();
    expect(texts(el)).toEqual(["pending:hello there"]);
    expect(el.querySelector(".chimein-badge")!.textContent).toBe("Awaiting moderation");
    expect(el.querySelector("[data-chimein-count]")!.textContent).toBe("");
    expect(JSON.parse(localStorage.getItem(KEY)!).mine).toHaveLength(1);
    expect(el.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("");

    // A later visit: the moderator rejected it.
    server.statuses = { n: "rejected" };
    const again = setup();
    await settle();
    expect(texts(again)).toEqual(["rejected:hello there"]);
    expect(server.calls.at(-1)!.path).toBe("/api/status?ids=n");
    again.querySelector<HTMLElement>('[data-action="dismiss"]')!.click();
    expect(texts(again)).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEY)!).mine).toEqual([]);
  });

  test("approved and deleted comments leave localStorage", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        mine: [comment("x", { status: "pending" }), comment("y", { status: "pending" })],
      }),
    );
    server.statuses = { x: "approved" };
    server.comments = [comment("x")];
    const el = setup();
    await settle();
    expect(texts(el)).toEqual(["public:comment x"]);
    expect(JSON.parse(localStorage.getItem(KEY)!).mine).toEqual([]);
  });

  test("without premoderation the comment is public at once", async () => {
    const el = setup({ premoderation: false });
    await settle();
    submit(el, "hello there");
    await settle();
    expect(texts(el)).toEqual(["public:hello there"]);
    expect(el.querySelector("[data-chimein-count]")!.textContent).toBe("1");
    expect(JSON.parse(localStorage.getItem(KEY)!).mine).toEqual([]);
  });

  test("server errors are shown and the text is kept", async () => {
    const el = setup();
    await settle();
    server.respond = (method) =>
      method === "POST"
        ? { status: 429, data: { error: { code: "rate_limited", message: "Slow down." } } }
        : undefined;
    const form = submit(el, "hello there");
    await settle();
    expect(form.querySelector(".chimein-error")!.textContent).toBe("Slow down.");
    expect(form.querySelector("textarea")!.value).toBe("hello there");
    expect(form.querySelector<HTMLButtonElement>("button[type=submit]")!.disabled).toBe(false);
  });

  test("replies open inline, remember the author and post against the right comment", async () => {
    server.comments = [comment("a")];
    const el = setup({}, [comment("a")]);
    await settle();
    localStorage.setItem(KEY, JSON.stringify({ author: { name: "Bo" } }));
    el.querySelector<HTMLElement>('[data-action="reply"]')!.click();
    const form = el.querySelector<HTMLFormElement>("form[data-reply-to]")!;
    expect(form.dataset.replyTo).toBe("a");
    expect(form.querySelector(".chimein-replying")!.textContent).toBe("Replying to Ann");

    submit(el, "a reply here", "form[data-reply-to]");
    await settle();
    const post = server.calls.find((call) => call.method === "POST")!;
    expect(post.body).toMatchObject({
      page: PAGE,
      replyTo: "a",
      body: "a reply here",
      website: "",
    });
    expect(el.querySelector("form[data-reply-to]")).toBeNull();
    expect(texts(el)).toEqual(["public:comment a", "pending:a reply here"]);
    expect(el.querySelector(".chimein-replies .chimein-comment")).not.toBeNull();
  });
});

describe("drafts", () => {
  const type = (el: HTMLElement, selector: string, value: string) => {
    const field = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const value = (el: HTMLElement, selector: string) =>
    el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)?.value;

  test("text, name and email survive a reload before anything is sent", async () => {
    let el = setup({}, [comment("a")]);
    type(el, "form textarea", "half a thought");
    type(el, 'form input[name="name"]', "Zoe");
    type(el, 'form input[name="email"]', "zoe@example.com");

    el = setup({}, [comment("a")]);
    // Restored on the baked HTML, before the first response arrives.
    expect(value(el, "form textarea")).toBe("half a thought");
    expect(value(el, 'form input[name="name"]')).toBe("Zoe");
    expect(value(el, 'form input[name="email"]')).toBe("zoe@example.com");
    await settle();
    expect(value(el, "form textarea")).toBe("half a thought");
    expect(server.calls.some((call) => call.method === "POST")).toBe(false);
  });

  test("a draft belongs to its page and is forgotten once the text is deleted", () => {
    let el = setup({}, []);
    type(el, "form textarea", "only here");
    expect(localStorage.getItem(`${KEY}:draft:${PAGE}`)).toContain("only here");
    expect(localStorage.getItem(`${KEY}:draft:/other/`)).toBeNull();

    type(el, "form textarea", "  ");
    expect(localStorage.getItem(`${KEY}:draft:${PAGE}`)).toBeNull();
    el = setup({}, []);
    expect(value(el, "form textarea")).toBe("");
  });

  test("sending clears the draft", async () => {
    server.config = toPublicConfig(resolveConfig());
    let el = setup({ premoderation: false }, []);
    await settle();
    type(el, "form textarea", "ready to send");
    el.querySelector("form")!.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
    await settle();
    expect(texts(el)).toEqual(["public:ready to send"]);
    expect(localStorage.getItem(`${KEY}:draft:${PAGE}`)).toBeNull();

    el = setup({ premoderation: false }, []);
    expect(value(el, "form textarea")).toBe("");
  });

  test("a reply in progress is reopened after a reload, and cancel discards it", async () => {
    server.comments = [comment("a"), comment("b")];
    let el = setup({}, server.comments);
    await settle();
    el.querySelector<HTMLElement>('#chimein-b [data-action="reply"]')!.click();
    type(el, "form[data-reply-to] textarea", "answering b");

    el = setup({}, server.comments);
    expect(el.querySelector("form[data-reply-to]")).toBeNull();
    await settle();
    const reply = el.querySelector<HTMLFormElement>("form[data-reply-to]")!;
    expect(reply.dataset.replyTo).toBe("b");
    expect(reply.previousElementSibling?.closest("#chimein-b")).not.toBeNull();
    expect(value(el, "form[data-reply-to] textarea")).toBe("answering b");
    expect(document.activeElement).not.toBe(reply.querySelector("textarea"));
    expect(value(el, "form:not([data-reply-to]) textarea")).toBe("");

    reply.querySelector<HTMLElement>('[data-action="cancel"]')!.click();
    el = setup({}, server.comments);
    await settle();
    expect(el.querySelector("form[data-reply-to]")).toBeNull();
  });

  test("a reply draft for a comment that is gone stays closed", async () => {
    server.comments = [comment("a")];
    let el = setup({}, server.comments);
    await settle();
    el.querySelector<HTMLElement>('#chimein-a [data-action="reply"]')!.click();
    type(el, "form[data-reply-to] textarea", "too late");

    server.comments = [];
    el = setup({}, []);
    await settle();
    expect(el.querySelector("form[data-reply-to]")).toBeNull();
  });

  test("typing a name does not undo what another tab saved meanwhile", async () => {
    const el = setup({}, [comment("a")]);
    await settle();
    // Another tab of the same site records a like and a pending comment.
    localStorage.setItem(
      KEY,
      JSON.stringify({ mine: [comment("p", { status: "pending" })], liked: ["a"], author: {} }),
    );
    type(el, 'form input[name="name"]', "Zoe");
    const stored = JSON.parse(localStorage.getItem(KEY)!);
    expect(stored.liked).toEqual(["a"]);
    expect(stored.mine).toHaveLength(1);
    expect(stored.author).toEqual({ name: "Zoe" });
  });
});

describe("likes", () => {
  test("toggle, persist and reconcile with the server count", async () => {
    server.comments = [comment("a", { likes: 4 })];
    const el = setup({}, [comment("a", { likes: 4 })]);
    await settle();
    const button = el.querySelector<HTMLElement>('[data-action="like"]')!;
    button.click();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(JSON.parse(localStorage.getItem(KEY)!).liked).toEqual(["a"]);
    await settle();
    expect(button.querySelector(".chimein-like-count")!.textContent).toBe("5");
    expect(server.calls.at(-1)).toMatchObject({ method: "POST", path: "/api/comments/a/like" });

    button.click();
    await settle();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(server.calls.at(-1)!.method).toBe("DELETE");
    expect(JSON.parse(localStorage.getItem(KEY)!).liked).toEqual([]);
  });

  test("a remembered like is restored on the baked HTML before any request", () => {
    localStorage.setItem(KEY, JSON.stringify({ liked: ["a"] }));
    const el = setup({}, [comment("a", { likes: 1 })]);
    expect(el.querySelector('[data-action="like"]')!.getAttribute("aria-pressed")).toBe("true");
  });

  test("a failed like is rolled back", async () => {
    vi.useFakeTimers();
    server.comments = [comment("a", { likes: 4 })];
    const el = setup({}, [comment("a", { likes: 4 })]);
    await vi.runAllTimersAsync();
    server.respond = (method) => (method === "POST" ? { status: 500, data: {} } : undefined);
    const button = el.querySelector<HTMLElement>('[data-action="like"]')!;
    button.click();
    await vi.runAllTimersAsync();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.querySelector(".chimein-like-count")!.textContent).toBe("4");
    expect(JSON.parse(localStorage.getItem(KEY)!).liked).toEqual([]);
    vi.useRealTimers();
  });
});

describe("deleting your own comment", () => {
  const deleteButton = (el: HTMLElement, id: string) =>
    el.querySelector<HTMLElement>(`#chimein-${id} > .chimein-item [data-action="delete"]`)!;
  const stored = () => JSON.parse(localStorage.getItem(KEY)!);

  test("the button shows only on comments this browser has a token for", async () => {
    server.comments = [comment("a"), comment("b")];
    localStorage.setItem(KEY, JSON.stringify({ tokens: { a: "tok-a" } }));
    const el = setup({}, server.comments);
    // Already on the baked HTML, before any request.
    expect(deleteButton(el, "a").hidden).toBe(false);
    expect(deleteButton(el, "b").hidden).toBe(true);
    await settle();
    expect(deleteButton(el, "a").hidden).toBe(false);
    expect(deleteButton(el, "b").hidden).toBe(true);
  });

  test("posting keeps the token, and two clicks delete the comment and the token", async () => {
    const el = setup({ premoderation: false });
    await settle();
    submit(el, "hello there");
    await settle();
    expect(stored().tokens).toEqual({ n: "tok-n" });

    const button = deleteButton(el, "n");
    expect(button.hidden).toBe(false);
    button.click();
    expect(button.textContent).toBe("Delete for good?");
    expect(server.calls.some((call) => call.method === "DELETE")).toBe(false);
    button.click();
    await settle();
    expect(server.calls.at(-1)).toMatchObject({ method: "DELETE", path: "/api/comments/n" });
    expect(server.auth.at(-1)).toBe("Bearer tok-n");
    expect(texts(el)).toEqual([]);
    expect(el.querySelector("[data-chimein-count]")!.textContent).toBe("");
    expect(stored().tokens).toEqual({});
  });

  test("a pending comment can be taken back too", async () => {
    const el = setup();
    await settle();
    submit(el, "hello there");
    await settle();
    expect(texts(el)).toEqual(["pending:hello there"]);
    deleteButton(el, "n").click();
    deleteButton(el, "n").click();
    await settle();
    expect(texts(el)).toEqual([]);
    expect(stored()).toMatchObject({ mine: [], tokens: {} });
  });

  test("a comment with replies turns into a placeholder", async () => {
    server.comments = [comment("a"), comment("b", { parentId: "a", depth: 1 })];
    localStorage.setItem(KEY, JSON.stringify({ tokens: { a: "tok-a" } }));
    server.respond = (method) =>
      method === "DELETE"
        ? {
            status: 200,
            data: {
              id: "a",
              removed: false,
              comment: comment("a", { deleted: true, body: "", name: null }),
            },
          }
        : undefined;
    const el = setup({}, server.comments);
    await settle();
    deleteButton(el, "a").click();
    deleteButton(el, "a").click();
    await settle();
    expect(texts(el)).toEqual([
      "public:This comment was deleted by its author.",
      "public:comment b",
    ]);
    expect(el.querySelector("#chimein-a")!.hasAttribute("data-deleted")).toBe(true);
    expect(deleteButton(el, "a")).toBeNull();
    expect(stored().tokens).toEqual({});
  });

  test("a refused deletion keeps the comment and says so", async () => {
    server.comments = [comment("a")];
    localStorage.setItem(KEY, JSON.stringify({ tokens: { a: "tok-a" } }));
    server.respond = (method) =>
      method === "DELETE"
        ? { status: 403, data: { error: { code: "forbidden", message: "No." } } }
        : undefined;
    const el = setup({}, server.comments);
    await settle();
    deleteButton(el, "a").click();
    deleteButton(el, "a").click();
    await settle();
    expect(texts(el)).toEqual(["public:comment a"]);
    expect(deleteButton(el, "a").textContent).toBe("Could not delete the comment. Try again.");
    expect(stored().tokens).toEqual({ a: "tok-a" });
  });

  test("a comment the moderator already removed just disappears", async () => {
    server.comments = [comment("a")];
    localStorage.setItem(KEY, JSON.stringify({ tokens: { a: "tok-a" } }));
    server.respond = (method) =>
      method === "DELETE"
        ? { status: 404, data: { error: { code: "not_found", message: "Gone." } } }
        : undefined;
    const el = setup({}, server.comments);
    await settle();
    deleteButton(el, "a").click();
    deleteButton(el, "a").click();
    await settle();
    expect(texts(el)).toEqual([]);
    expect(stored().tokens).toEqual({});
  });

  test("switched off on the page only: no button, but the token is still kept", async () => {
    server.comments = [comment("a")];
    server.config = toPublicConfig(resolveConfig({ defaultLocale: "en", premoderation: false }));
    localStorage.setItem(KEY, JSON.stringify({ tokens: { a: "tok-a" } }));
    document.body.innerHTML = renderSection(
      { config: server.config, comments: server.comments },
      { page: PAGE, api: API, selfDelete: false },
    );
    const el = document.querySelector<HTMLElement>("[data-chimein]")!;
    mount(el);
    await settle();
    expect(deleteButton(el, "a").hidden).toBe(true);
    submit(el, "hello there");
    await settle();
    expect(deleteButton(el, "n").hidden).toBe(true);
    expect(stored().tokens).toEqual({ a: "tok-a", n: "tok-n" });
  });

  test("switched off in the Worker config: there is no button at all", async () => {
    server.comments = [comment("a")];
    localStorage.setItem(KEY, JSON.stringify({ tokens: { a: "tok-a" } }));
    const el = setup({ selfDelete: false, premoderation: false }, server.comments);
    await settle();
    expect(el.querySelector('[data-action="delete"]')).toBeNull();
    submit(el, "hello there");
    await settle();
    expect(stored().tokens).toEqual({ a: "tok-a" });
  });
});

describe("private comments", () => {
  const box = (el: HTMLElement) => el.querySelector<HTMLInputElement>('input[name="private"]');

  test("the checkbox is there only when the Worker allows it", async () => {
    const off = setup();
    await settle();
    expect(box(off)).toBeNull();
    const on = setup({ privateComments: true });
    await settle();
    expect(box(on)).not.toBeNull();
  });

  test("a private comment stays with its author, marked, also once it is approved", async () => {
    const config = { privateComments: true, premoderation: false };
    const el = setup(config);
    await settle();
    box(el)!.checked = true;
    submit(el, "just for you");
    await settle();
    expect(server.calls.at(-1)!.body).toMatchObject({ body: "just for you", private: true });
    expect(texts(el)).toEqual(["private:just for you"]);
    expect(el.querySelector(".chimein-badge")!.textContent).toBe("Private");
    expect(el.querySelector("[data-chimein-count]")!.textContent).toBe("");
    expect(box(el)!.checked).toBe(false);
    expect(el.querySelector('#chimein-n [data-action="like"]')).toBeNull();

    // A later visit. The server says approved, and the comment is in no public list.
    server.statuses = { n: "approved" };
    const again = setup(config);
    await settle();
    expect(texts(again)).toEqual(["private:just for you"]);

    // The site owner deleted it.
    server.statuses = {};
    const last = setup(config);
    await settle();
    expect(texts(last)).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ mine: [], tokens: {} });
  });

  test("an ordinary comment posted next to the box is public", async () => {
    const el = setup({ privateComments: true, premoderation: false });
    await settle();
    submit(el, "hello there");
    await settle();
    expect(server.calls.at(-1)!.body.private).toBe(false);
    expect(texts(el)).toEqual(["public:hello there"]);
  });
});
