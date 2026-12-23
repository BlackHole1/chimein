import { describe, expect, test } from "vite-plus/test";
import {
  buildTree,
  countWords,
  defaultConfig,
  localeSettings,
  normalizeInput,
  renderBody,
  renderSection,
  resolveConfig,
  toPublicConfig,
  validateComment,
} from "../src/index.ts";
import type { PublicComment, UserConfig } from "../src/index.ts";

describe("countWords", () => {
  test.each([
    ["你好", 2],
    ["好", 1],
    ["hello world", 2],
    ["hello", 1],
    ["你好 world", 3],
    ["hello你好", 3],
    ["don't stop", 2],
    ["well-known fact", 2],
    ["こんにちは", 5],
    ["안녕하세요 여러분", 2],
    ["!!! ... ???", 0],
    ["", 0],
    ["  \n ", 0],
    ["v2 is out", 3],
  ])("%j -> %i", (text, expected) => {
    expect(countWords(text)).toBe(expected);
  });
});

describe("config", () => {
  test("defaults", () => {
    const config = resolveConfig();
    expect(config).toEqual(defaultConfig);
    expect(config.fields).toEqual({ name: "optional", email: "optional" });
    expect(config.minWords).toBe(2);
    expect(config.maxDepth).toBe(3);
    expect(config.premoderation).toBe(true);
    expect(config.likes).toBe(true);
    expect(config.selfDelete).toBe(true);
    expect(config.privateComments).toBe(false);
    expect(config.credit).toBe(true);
  });

  test("rejects invalid values", () => {
    expect(() => resolveConfig({ maxDepth: 0 })).toThrow();
    expect(() => resolveConfig({ fields: { name: "nope" as never } })).toThrow();
  });

  test("public config hides server only settings", () => {
    const config = toPublicConfig(resolveConfig({ allowedOrigins: ["https://a.dev"] }));
    expect(config).not.toHaveProperty("allowedOrigins");
    expect(config).not.toHaveProperty("rateLimit");
  });

  test("per locale overrides fall back from region to language", () => {
    const config = resolveConfig({
      locales: { zh: { minWords: 4, showMinWordsHint: true, strings: { submit: "发送" } } },
    });
    const zh = localeSettings(config, "zh-CN");
    expect(zh.minWords).toBe(4);
    expect(zh.showMinWordsHint).toBe(true);
    expect(zh.strings.submit).toBe("发送");
    expect(zh.strings.reply).toBe("回复");
    const en = localeSettings(config, "en-US");
    expect(en.minWords).toBe(2);
    expect(en.strings.submit).toBe("Post comment");
    expect(localeSettings(config, "<script>").locale).toBe("en");
  });
});

describe("validateComment", () => {
  const check = (input: Record<string, unknown>, user = {}) => {
    const config = resolveConfig(user);
    return validateComment(
      normalizeInput({ page: "/a", body: "", ...input }, config),
      config,
      localeSettings(config, "en"),
    )?.code;
  };

  test("minimum words", () => {
    expect(check({ body: "hi" })).toBe("too_short");
    expect(check({ body: "好" })).toBe("too_short");
    expect(check({ body: "你好" })).toBeUndefined();
    expect(check({ body: "hi there" })).toBeUndefined();
    expect(check({ body: "hi" }, { minWords: 1 })).toBeUndefined();
    expect(check({ body: "  " }, { minWords: 0 })).toBe("too_short");
  });

  test("field modes", () => {
    expect(check({ body: "hi there" }, { fields: { name: "required" } })).toBe("name_required");
    expect(check({ body: "hi there" }, { fields: { email: "required" } })).toBe("email_required");
    expect(check({ body: "hi there", email: "nope" })).toBe("email_invalid");
    expect(
      check({ body: "hi there", email: "nope" }, { fields: { email: "hidden" } }),
    ).toBeUndefined();
  });

  test("hidden fields are dropped", () => {
    const config = resolveConfig({ fields: { name: "hidden", email: "hidden" } });
    const input = normalizeInput({ page: "/a", body: "x", name: "Eve", email: "e@e.dev" }, config);
    expect(input.name).toBeNull();
    expect(input.email).toBeNull();
  });

  test("a private comment needs the setting", () => {
    expect(check({ body: "hi there", private: true })).toBe("private_disabled");
    expect(check({ body: "hi there", private: true }, { privateComments: true })).toBeUndefined();
    // Anything but true is a public comment.
    expect(check({ body: "hi there", private: "yes" })).toBeUndefined();
  });

  test("length", () => {
    expect(check({ body: "a b ".repeat(2000) }, { maxLength: 100 })).toBe("too_long");
  });
});

const comment = (id: string, patch: Partial<PublicComment> = {}): PublicComment => ({
  id,
  page: "/a",
  parentId: null,
  replyToId: null,
  depth: 0,
  name: null,
  body: "hello world",
  likes: 0,
  createdAt: 1_700_000_000_000 + Number.parseInt(id, 36),
  ...patch,
});

describe("render", () => {
  const config = toPublicConfig(resolveConfig());

  test("escapes everything user supplied", () => {
    const html = renderSection(
      {
        config,
        comments: [
          comment("a", {
            name: '<img src=x onerror="alert(1)">',
            body: "<script>alert(1)</script> & 'q'",
          }),
        ],
      },
      { page: '/a"><script>' },
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &#39;q&#39;");
  });

  test("links are nofollow and cannot break out of the attribute", () => {
    const html = renderBody(
      'see https://example.com/a?b=1&c=2. and "https://x.dev/"onmouseover=alert(1)',
    );
    expect(html).toContain(
      '<a href="https://example.com/a?b=1&amp;c=2" rel="ugc nofollow noopener" target="_blank">https://example.com/a?b=1&amp;c=2</a>.',
    );
    expect(html).toContain('<a href="https://x.dev/" rel');
    expect(html).not.toMatch(/<a[^>]*onmouseover/);
  });

  test("threads nest, without schema.org markup", () => {
    const html = renderSection(
      {
        config,
        comments: [
          comment("a", { name: "Ann" }),
          comment("b", { parentId: "a", replyToId: "a", depth: 1 }),
          comment("c", { parentId: "b", replyToId: "b", depth: 2 }),
          comment("d", { parentId: "b", replyToId: "c", depth: 2 }),
        ],
      },
      { page: "/a", locale: "zh-CN", api: "https://c.example.com" },
    );
    expect(html).toContain('<span class="chimein-author">Ann</span>');
    expect(html).not.toMatch(/itemscope|itemprop|itemtype|schema\.org/);
    expect(html).toContain('data-api="https://c.example.com"');
    expect(html).toContain('lang="zh-CN"');
    expect(html).toContain("发表评论");
    expect(html.match(/chimein-replies/g)).toHaveLength(2);
    expect(html).toContain('<a class="chimein-mention" href="#chimein-c">@匿名</a>');
    expect(html).not.toContain("至少");
  });

  test("appearance becomes attributes on the section and the honeypot stays hidden without CSS", () => {
    const html = renderSection(
      { config, comments: [] },
      {
        page: "/a",
        theme: 'x"y',
        palette: "nord",
        light: "solarized-light",
        dark: "dracula",
        boxed: true,
      },
    );
    expect(html).toContain('data-chimein-theme="x&quot;y" data-chimein-palette="nord"');
    expect(html).toContain('data-chimein-light="solarized-light" data-chimein-dark="dracula"');
    expect(html).toContain('data-chimein-dark="dracula" data-chimein-boxed');
    expect(html).toMatch(/<input class="chimein-hp"[^>]* hidden>/);
    expect(renderSection({ config, comments: [] }, { page: "/a" })).not.toMatch(
      /data-chimein-(?:theme|palette|light|dark|boxed)/,
    );
  });

  test("claims a language only when the caller asked for one", () => {
    expect(renderSection({ config, comments: [] }, { page: "/a" })).not.toContain("lang=");
    expect(renderSection({ config, comments: [] }, { page: "/a", locale: "ja" })).toContain(
      'lang="ja"',
    );
  });

  test("config drives the form", () => {
    const hidden = renderSection(
      {
        config: toPublicConfig(
          resolveConfig({
            fields: { name: "hidden", email: "required" },
            likes: false,
            maxDepth: 1,
            showMinWordsHint: true,
            locales: { zh: { minWords: 5 } },
          }),
        ),
        comments: [comment("a")],
      },
      { page: "/a", locale: "zh" },
    );
    expect(hidden).not.toContain('name="name"');
    expect(hidden).toMatch(/name="email"[^>]*required/);
    expect(hidden).not.toContain("chimein-like");
    expect(hidden).not.toContain('data-action="reply"');
    expect(hidden).toContain("写下你的评论 (至少 5 个字)");
  });

  test("own pending and rejected comments are marked", () => {
    const html = renderSection(
      {
        config,
        comments: [comment("a", { status: "pending" }), comment("b", { status: "rejected" })],
      },
      { page: "/a" },
    );
    expect(html).toContain('data-status="pending"');
    expect(html).toContain("Awaiting moderation");
    expect(html).toContain("Not approved");
    expect(html).toContain('data-action="dismiss"');
    expect(html).not.toContain('data-action="like"');
  });

  test("the delete button is baked into every comment and hidden", () => {
    const html = renderSection({ config, comments: [comment("a")] }, { page: "/a" });
    expect(html).toMatch(/data-action="delete" hidden>Delete</);
    expect(html).not.toContain("data-self-delete");

    const off = toPublicConfig(resolveConfig({ selfDelete: false }));
    expect(renderSection({ config: off, comments: [comment("a")] }, { page: "/a" })).not.toContain(
      'data-action="delete"',
    );
    // The site can hide it on its own, without the Worker's say.
    expect(
      renderSection({ config, comments: [comment("a")] }, { page: "/a", selfDelete: false }),
    ).toContain('data-self-delete="off"');
  });

  test("the credit closes the section, in the language of the page, unless it is turned off", () => {
    const render = (user: UserConfig, locale = "en") =>
      renderSection(
        { config: toPublicConfig(resolveConfig(user)), comments: [comment("a")] },
        { page: "/a", locale },
      );
    const link = (text: string) =>
      `<p class="chimein-credit"><a href="https://chimein.bugs.cc/" rel="nofollow noopener" target="_blank">${text}</a></p></section>`;
    for (const formPosition of ["top", "bottom"] as const) {
      const html = render({ formPosition });
      expect(html.endsWith(link("Made with chimein"))).toBe(true);
      expect(html.match(/chimein-credit/g)).toHaveLength(1);
    }
    expect(render({}, "zh-CN")).toContain(link("由 chimein 驱动"));
    expect(render({ locales: { en: { strings: { credit: "<b>" } } } })).toContain(
      link("&lt;b&gt;"),
    );
    expect(render({ credit: false })).not.toContain("chimein-credit");
  });

  test("a deleted comment keeps its place without text or actions", () => {
    const html = renderSection(
      {
        config,
        comments: [
          comment("a", { deleted: true, body: "" }),
          comment("b", { parentId: "a", depth: 1 }),
        ],
      },
      { page: "/a" },
    );
    const first = html.slice(html.indexOf('id="chimein-a"'), html.indexOf('id="chimein-b"'));
    expect(first).toContain("data-deleted");
    expect(first).toContain("This comment was deleted by its author.");
    expect(first).not.toContain("data-action");
    expect(html.slice(html.indexOf('id="chimein-b"'))).toContain('data-action="reply"');
  });

  test("private comments: a checkbox when allowed, a badge for the author, never counted", () => {
    expect(renderSection({ config, comments: [] }, { page: "/a" })).not.toContain('name="private"');
    const html = renderSection(
      {
        config: toPublicConfig(resolveConfig({ privateComments: true })),
        comments: [comment("a"), comment("b", { private: true, status: "approved" })],
      },
      { page: "/a" },
    );
    expect(html).toMatch(/type="checkbox" name="private"/);
    expect(html).toContain("Only the site owner can see this");
    const own = html.slice(html.indexOf('id="chimein-b"'));
    expect(own).toContain('data-status="private"');
    expect(own).toContain(">Private<");
    expect(own).not.toContain('data-action="like"');
    expect(own).not.toContain('data-action="reply"');
    expect(html).toContain("data-chimein-count>1<");
  });

  test("tree sorting", () => {
    const list = [comment("b"), comment("a"), comment("c", { parentId: "a", depth: 1 })];
    expect(buildTree(list).map((node) => node.id)).toEqual(["a", "b"]);
    expect(buildTree(list, "newest").map((node) => node.id)).toEqual(["b", "a"]);
    expect(buildTree([comment("x", { parentId: "gone" })])).toEqual([]);
  });
});
