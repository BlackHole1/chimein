import type { PublicComment } from "@chimein-js/core";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { startDemoServer } from "../src/demo/server.ts";
import type { DemoServer } from "../src/demo/server.ts";
import { conversation, DEMO_PAGE, ownerConversation, still } from "../src/lib/sample.ts";

interface Posted {
  comment: PublicComment;
  token?: string;
}

let count = 0;
let origin = "";
let server: DemoServer;

beforeEach(() => {
  count += 1;
  origin = `https://test${count}.invalid`;
  server = startDemoServer(origin, conversation("en"), { premoderation: false });
});

const list = async (): Promise<Array<PublicComment>> => {
  const response = await fetch(`${origin}/api/comments?page=${encodeURIComponent(DEMO_PAGE)}`);
  const data = (await response.json()) as { comments: Array<PublicComment> };
  return data.comments;
};
const post = async (fields: Record<string, string | boolean>): Promise<Response> =>
  fetch(`${origin}/api/comments`, {
    method: "POST",
    body: JSON.stringify({ page: DEMO_PAGE, body: "Two words", ...fields }),
  });
const remove = async (id: string, token: string): Promise<Response> =>
  fetch(`${origin}/api/comments/${id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });

describe("the Worker in the page", () => {
  it("applies the rules of the real one", async () => {
    expect((await post({ body: "One" })).status).toBe(422);
    expect((await post({ private: true })).status).toBe(422);
    expect((await post({ replyTo: "nope" })).status).toBe(422);
    expect(await list()).toHaveLength(conversation("en").length);
  });

  it("holds a comment until the owner approves it", async () => {
    server.configure({ premoderation: true });
    const { comment } = (await (await post({ name: "Kai" })).json()) as Posted;
    expect(comment.status).toBe("pending");
    expect((await list()).some((item) => item.id === comment.id)).toBe(false);
    expect(server.queue()).toMatchObject([{ id: comment.id, status: "pending" }]);
    server.review(comment.id, "approved");
    expect((await list()).some((item) => item.id === comment.id)).toBe(true);
    expect(server.queue()).toEqual([]);
  });

  it("never lists a private comment", async () => {
    server.configure({ privateComments: true });
    const { comment } = (await (await post({ private: true })).json()) as Posted;
    expect((await list()).some((item) => item.id === comment.id)).toBe(false);
    expect(server.queue()).toMatchObject([{ id: comment.id, private: true }]);
  });

  it("deletes with the token and keeps the place of an answered comment", async () => {
    const { comment, token = "" } = (await (await post({})).json()) as Posted;
    const reply = (await (await post({ replyTo: comment.id })).json()) as Posted;
    expect((await remove(comment.id, "wrong")).status).toBe(403);
    expect(await (await remove(comment.id, token)).json()).toMatchObject({
      removed: false,
      comment: { deleted: true, body: "" },
    });
    expect(await (await remove(reply.comment.id, reply.token ?? "")).json()).toMatchObject({
      removed: true,
    });
    expect(await list()).toHaveLength(conversation("en").length);
  });
});

describe("the sample sections", () => {
  it("leaves ids and structured data out of the ones to look at", () => {
    const html = still("en", "card");
    expect(html).toContain('data-chimein-theme="card"');
    expect(html).not.toMatch(/ id=| itemscope| itemprop=| data-chimein[ >]/);
  });

  it("gives the moderation demo its own ids", () => {
    const ids = new Set(conversation("en").map((comment) => comment.id));
    expect(ownerConversation("en")).toHaveLength(2);
    expect(ownerConversation("en").some((comment) => ids.has(comment.id))).toBe(false);
  });
});
