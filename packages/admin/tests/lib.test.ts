import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { dicts, pickDict } from "../src/i18n/index.ts";
import { ApiError, createApi, settle } from "../src/lib/api.ts";
import { commentsHref, parseRoute, reportsHref } from "../src/lib/route.ts";
import { axisTop } from "../src/lib/scale.ts";
import { pageUrl } from "../src/lib/site.ts";
import { ago } from "../src/lib/time.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("routes", () => {
  test("a link and its route say the same", () => {
    const filter = { status: "all", page: "/a b/?x=1&y", privateOnly: true, offset: 40 } as const;
    expect(parseRoute(commentsHref(filter), "pending")).toEqual({ view: "comments", ...filter });
    expect(parseRoute(reportsHref(90), "pending")).toEqual({ view: "reports", days: 90 });
  });

  test("falls back when the hash makes no sense", () => {
    expect(parseRoute("", "approved")).toEqual({ view: "reports", days: 30 });
    expect(parseRoute("#/nowhere", "approved")).toEqual({ view: "reports", days: 30 });
    expect(parseRoute("#/comments", "approved")).toEqual({
      view: "comments",
      status: "approved",
      page: null,
      privateOnly: false,
      offset: 0,
    });
    expect(parseRoute("#/comments?status=bogus&offset=-3", "pending")).toMatchObject({
      status: "pending",
      offset: 0,
    });
    expect(parseRoute("#/reports?days=9999", "pending")).toEqual({ view: "reports", days: 30 });
  });
});

describe("api", () => {
  const answer = (status: number, body: unknown) => {
    const fetcher = vi.fn(async (_url: URL, _init: RequestInit) => Response.json(body, { status }));
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  };

  test("calls the Worker that serves the page, with the token in a header only", async () => {
    const fetcher = answer(200, { comments: [], total: 0 });
    await createApi("secret").list({ status: "all", page: "/a/", privateOnly: false, offset: 20 });
    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toBe(
      "https://comments.example.com/admin/comments?status=all&limit=20&offset=20&context=1&page=%2Fa%2F",
    );
    expect(init.headers).toEqual({ authorization: "Bearer secret" });
  });

  test("tells a wrong token from a Worker without one", async () => {
    const refused = vi.fn();
    answer(401, { error: { message: "no" } });
    await expect(createApi("x", refused).stats()).rejects.toMatchObject({ kind: "wrong_token" });
    expect(refused).toHaveBeenCalledOnce();
    answer(503, { error: { message: "no" } });
    await expect(createApi("x", refused).stats()).rejects.toMatchObject({ kind: "admin_off" });
    expect(refused).toHaveBeenCalledOnce();
  });

  test("an answer that is not JSON counts as no answer", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    await expect(createApi("x").stats()).rejects.toMatchObject({ kind: "unreachable" });
  });
});

test("a comment that is gone already is not a failure", async () => {
  const result = await settle(["a", "gone", "broken", "b"], async (id) => {
    if (id === "gone") {
      throw new ApiError("not_found", "Comment not found.");
    }
    if (id === "broken") {
      throw new ApiError("other", "Internal error.");
    }
    return id;
  });
  expect(result.done).toEqual(["a", "b"]);
  expect(result.failed).toBe(1);
  expect(result.error?.message).toBe("Internal error.");
});

test("the axis ends on a round number with a whole half", () => {
  expect([0, 1, 2, 3, 7, 11, 21, 99, 101].map(axisTop)).toEqual([2, 2, 2, 4, 8, 20, 40, 100, 200]);
});

test("picks the closest language", () => {
  const locale = (...wanted: Array<string | null>) => pickDict(wanted).locale;
  expect(locale(null, "zh-Hans-CN")).toBe("zh-CN");
  expect(locale("zh-HK")).toBe("zh-TW");
  // The script says more than the region.
  expect(locale("zh-Hans-HK")).toBe("zh-CN");
  expect(locale("zh-Hant-CN")).toBe("zh-TW");
  expect(locale("ja-JP", "en")).toBe("ja");
  expect(locale("fr", "ja")).toBe("ja");
  expect(locale("fr")).toBe("en");
  expect(locale()).toBe("en");
  expect(new Set(dicts.map((dict) => dict.locale)).size).toBe(4);
});

test("a page of the site is linked only when it is on the site", () => {
  const origins = ["*", "http://localhost:4321", "https://blog.example"];
  expect(pageUrl("/post/?a=1", origins)).toBe("https://blog.example/post/?a=1");
  expect(pageUrl("//evil.example/post/", origins)).toBeNull();
  expect(pageUrl(String.raw`/\evil.example/post/`, origins)).toBeNull();
  expect(pageUrl("javascript:alert(1)", origins)).toBeNull();
  expect(pageUrl("/post/", ["*"])).toBeNull();
});

test("times are relative for a week and dates after that", () => {
  // Noon where the test runs, because that is where the dates are written for.
  const now = new Date(2026, 11, 24, 12).getTime();
  const before = (minutes: number) => ago(now - minutes * 60_000, "en", now);
  expect(before(0)).toBe("now");
  expect(before(59)).toBe("59 minutes ago");
  expect(before(23 * 60)).toBe("23 hours ago");
  expect(before(25 * 60)).toBe("yesterday");
  expect(before(10 * 24 * 60)).toBe("Dec 14");
  expect(before(400 * 24 * 60)).toBe("Nov 19, 2025");
});
