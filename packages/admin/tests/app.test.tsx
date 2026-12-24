import type { AdminComment } from "@chimein-js/core";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { App } from "../src/app.tsx";

const TOKEN = "right";

function comment(id: string, patch: Partial<AdminComment> = {}): AdminComment {
  return {
    id,
    page: "/post/",
    parentId: null,
    replyToId: null,
    depth: 0,
    name: id,
    body: `body of ${id}`,
    likes: 0,
    createdAt: Date.parse("2026-12-24T10:00:00Z"),
    email: null,
    status: "pending",
    locale: "en",
    reviewedAt: null,
    deleted: false,
    private: false,
    ...patch,
  };
}

/** A Worker with just enough behind it: the list, the counts and the three decisions. */
function worker(comments: Array<AdminComment>, premoderation = true) {
  const state = {
    comments,
    token: TOKEN,
    calls: [] as Array<string>,
    /** Runs before a request is answered: it can hold the answer back or give another one. */
    before: async (_path: string): Promise<Response | undefined> => undefined,
  };
  vi.stubGlobal("fetch", async (input: URL, init: RequestInit) => {
    const url = new URL(input);
    const path = url.pathname.replace("/admin/", "");
    state.calls.push(`${init.method} ${path}`);
    const instead = await state.before(path);
    if (instead) {
      return instead;
    }
    const headers = init.headers as Record<string, string>;
    if (headers.authorization !== `Bearer ${state.token}`) {
      return Response.json({ error: { message: "Invalid" } }, { status: 401 });
    }
    const count = (status: string) => state.comments.filter((c) => c.status === status).length;
    const [, id, action] = path.split("/");
    if (path === "config") {
      return Response.json({
        config: { premoderation, privateComments: false, allowedOrigins: ["https://blog.example"] },
      });
    }
    if (path === "stats") {
      return Response.json({
        pending: count("pending"),
        approved: count("approved"),
        rejected: count("rejected"),
        private: 0,
        pages: 1,
      });
    }
    if (path === "report") {
      return Response.json({
        timeZone: "UTC",
        since: 0,
        days: [
          { day: "2026-12-22", pending: 0, approved: 0, rejected: 0 },
          { day: "2026-12-23", pending: 0, approved: 0, rejected: 0 },
          { day: "2026-12-24", pending: 1, approved: 2, rejected: 0 },
        ],
        replies: 1,
        likes: 5,
        pages: [{ page: "/post/", comments: 3 }],
      });
    }
    if (id === undefined) {
      const status = url.searchParams.get("status");
      const found = state.comments.filter((c) => status === "all" || c.status === status);
      const pages = [...new Set(found.map((c) => c.page))];
      return Response.json({
        comments: found,
        total: found.length,
        parents: state.comments.filter((c) => found.some((reply) => reply.replyToId === c.id)),
        pages: pages.map((page) => ({
          page,
          comments: found.filter((c) => c.page === page).length,
        })),
      });
    }
    if (init.method === "DELETE") {
      state.comments = state.comments.filter((c) => c.id !== id);
      return Response.json({ deleted: 1 });
    }
    const target = state.comments.find((c) => c.id === id)!;
    if (action !== undefined) {
      target.status = action === "approve" ? "approved" : "rejected";
    }
    return Response.json({ comment: target });
  });
  return state;
}

async function signIn(token = TOKEN) {
  fireEvent.change(screen.getByLabelText("Admin token"), { target: { value: token } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await act(async () => {});
}

function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new Event("hashchange"));
  });
}

/** Holds back the next answer to a path until it is let go. */
function holdNext(state: ReturnType<typeof worker>, path: string) {
  let open = () => {};
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  let held = false;
  state.before = async (asked) => {
    if (asked === path && !held) {
      held = true;
      await gate;
    }
    return undefined;
  };
  return async () => {
    open();
    await act(async () => {
      await new Promise((done) => {
        setTimeout(done, 20);
      });
    });
  };
}

const row = async (name: string) =>
  within((await screen.findByRole("heading", { name })).closest("li")!);

beforeEach(() => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["en"]);
  window.location.hash = "#/comments";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

test("a wrong token is refused and not kept", async () => {
  worker([]);
  render(<App />);
  await signIn("wrong");
  await screen.findByText("This is not the admin token of this Worker.");
  expect(sessionStorage).toHaveLength(0);
  expect(localStorage).toHaveLength(0);
});

test("the token stays in the tab unless the owner asks for more", async () => {
  worker([comment("Ann")]);
  render(<App />);
  await signIn();
  await row("Ann");
  expect(sessionStorage.getItem("chimein-admin-token")).toBe(TOKEN);
  expect(localStorage.getItem("chimein-admin-token")).toBeNull();
  cleanup();
  sessionStorage.clear();

  render(<App />);
  fireEvent.click(screen.getByText("Stay signed in on this device"));
  await signIn();
  await row("Ann");
  expect(sessionStorage.getItem("chimein-admin-token")).toBeNull();
  expect(localStorage.getItem("chimein-admin-token")).toBe(TOKEN);
});

test("approving takes a comment out of the queue", async () => {
  const state = worker([comment("Ann"), comment("Bob")]);
  render(<App />);
  await signIn();
  fireEvent.click((await row("Ann")).getByRole("button", { name: "Approve" }));
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Ann" })).toBeNull());
  expect(state.calls).toContain("POST comments/Ann/approve");
  await row("Bob");
  await screen.findByText("1 comment approved");
});

test("nothing is deleted before the owner confirms", async () => {
  const state = worker([comment("Ann")]);
  render(<App />);
  await signIn();
  fireEvent.click((await row("Ann")).getByRole("button", { name: "Delete" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  expect(state.calls).not.toContain("DELETE comments/Ann");
  fireEvent.click(dialog.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(state.calls).toContain("DELETE comments/Ann"));
  await screen.findByText("Nothing to review");
});

test("a question about deleting goes away with the list it was asked in", async () => {
  const state = worker([comment("Ann", { status: "approved" }), comment("Bob")]);
  window.location.hash = "#/comments?status=approved";
  render(<App />);
  await signIn();
  fireEvent.click((await row("Ann")).getByRole("button", { name: "Delete" }));
  const confirm = within(await screen.findByRole("alertdialog")).getByRole("button", {
    name: "Delete",
  });
  // The back button of the browser works while the dialog is open.
  goTo("#/comments?status=pending");
  // Pressed while the dialog is on its way out.
  fireEvent.click(confirm);
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await row("Bob");
  expect(state.calls).not.toContain("DELETE comments/Ann");
});

test("several comments are handled at once", async () => {
  const state = worker([comment("Ann"), comment("Bob"), comment("Cy")]);
  render(<App />);
  await signIn();
  await row("Ann");
  fireEvent.click(screen.getByLabelText("Select the comment by Ann"));
  fireEvent.click(screen.getByLabelText("Select the comment by Cy"));
  const bar = within(screen.getByRole("region", { name: "2 selected" }));
  fireEvent.click(bar.getByRole("button", { name: "Reject" }));
  await screen.findByText("2 comments rejected");
  expect(screen.queryByRole("region", { name: "2 selected" })).toBeNull();
  expect(state.comments.map((c) => c.status)).toEqual(["rejected", "pending", "rejected"]);

  // What is left can be picked with one box, and let go again.
  fireEvent.click(screen.getByLabelText("Select all"));
  fireEvent.click(
    within(screen.getByRole("region", { name: "1 selected" })).getByRole("button", {
      name: "Clear the selection",
    }),
  );
  expect(screen.queryByRole("region", { name: "1 selected" })).toBeNull();
  screen.getByRole("navigation", { name: "Filter by status" });
});

test("comments stand under the page they were written on, with what they answer", async () => {
  worker([
    comment("Ann"),
    comment("Bob", { page: "/other/" }),
    comment("Cy", { replyToId: "Dee" }),
    comment("Dee", { status: "approved" }),
    comment("Eve", { replyToId: "nobody", page: "/other/" }),
  ]);
  render(<App />);
  await signIn();
  await row("Ann");
  const post = within(screen.getByRole("region", { name: "/post/" }));
  expect(post.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
    "Ann",
    "Cy",
  ]);
  expect(post.getByRole("link", { name: "Open page" }).getAttribute("href")).toBe(
    "https://blog.example/post/",
  );
  const quote = post.getByRole("button", { name: /In reply to Dee:.*body of Dee/ });
  expect(quote.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(quote);
  expect(quote.getAttribute("aria-expanded")).toBe("true");
  (await row("Eve")).getByText("The comment it replies to is gone.");
});

test("a page without a match keeps its title and the way back to the others", async () => {
  worker([comment("Ann")]);
  window.location.hash = "#/comments?status=rejected&page=%2Fpost%2F";
  render(<App />);
  await signIn();
  const post = within(await screen.findByRole("region", { name: "/post/" }));
  expect(post.getByRole("link", { name: "Show every page" }).getAttribute("href")).toBe(
    "#/comments?status=rejected",
  );
  screen.getByText("No comments here");
});

test("a private comment is marked as read, never offered for publishing", async () => {
  worker([comment("Ann", { private: true }), comment("Bob", { deleted: true, body: "" })]);
  render(<App />);
  await signIn();
  const ann = await row("Ann");
  ann.getByRole("button", { name: "Mark as read" });
  expect(ann.queryByRole("button", { name: "Approve" })).toBeNull();
  expect(ann.queryByRole("button", { name: "Reject" })).toBeNull();
  // The empty place of a deleted comment can only be removed.
  const bob = await row("Bob");
  expect(bob.getAllByRole("button").map((button) => button.textContent)).toEqual(["Delete"]);
});

test("a token that stops working leads back to the login", async () => {
  const state = worker([comment("Ann")]);
  render(<App />);
  await signIn();
  const ann = await row("Ann");
  state.token = "changed";
  fireEvent.click(ann.getByRole("button", { name: "Approve" }));
  await screen.findByText("The admin token has changed. Sign in with the new one.");
  expect(sessionStorage).toHaveLength(0);
});

test("a late refusal of the old token leaves the new session alone", async () => {
  const state = worker([comment("Ann")]);
  window.location.hash = "";
  render(<App />);
  await signIn();
  await screen.findByRole("table");
  const letGo = holdNext(state, "stats");
  state.token = "changed";
  fireEvent(document, new Event("visibilitychange"));
  await screen.findByText("The admin token has changed. Sign in with the new one.");
  await signIn("changed");
  await screen.findByRole("table");
  await letGo();
  screen.getByRole("table");
  expect(sessionStorage.getItem("chimein-admin-token")).toBe("changed");
});

test("a check of the saved token that ends after signing out does not sign in", async () => {
  sessionStorage.setItem("chimein-admin-token", TOKEN);
  const state = worker([comment("Ann")]);
  const letGo = holdNext(state, "config");
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  await row("Ann");
  fireEvent.click(screen.getByRole("button", { name: "Menu" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
  await screen.findByLabelText("Admin token");
  await letGo();
  screen.getByLabelText("Admin token");
});

test("comments of the last filter are only to look at while the next ones load", async () => {
  const state = worker([comment("Ann", { status: "approved" }), comment("Bob")]);
  window.location.hash = "#/comments?status=approved";
  render(<App />);
  await signIn();
  await row("Ann");
  fireEvent.click(screen.getByLabelText("Select the comment by Ann"));
  screen.getByRole("region", { name: "1 selected" });

  const letGo = holdNext(state, "comments");
  goTo("#/comments?status=pending");
  const ann = await row("Ann");
  for (const button of ann.getAllByRole<HTMLButtonElement>("button")) {
    expect(button.disabled).toBe(true);
  }
  expect(screen.queryByRole("region", { name: "1 selected" })).toBeNull();
  for (const box of screen.getAllByRole("checkbox")) {
    expect(box.getAttribute("aria-disabled")).toBe("true");
  }
  await letGo();
  const bob = await row("Bob");
  expect(bob.getByRole<HTMLButtonElement>("button", { name: "Approve" }).disabled).toBe(false);
  expect(screen.queryByRole("heading", { name: "Ann" })).toBeNull();
});

test("an action that ends after a change of filter refreshes the new list", async () => {
  const state = worker([comment("Ann"), comment("Bob"), comment("Cy", { status: "approved" })]);
  render(<App />);
  await signIn();
  const letGo = holdNext(state, "comments/Ann/approve");
  fireEvent.click((await row("Ann")).getByRole("button", { name: "Approve" }));
  goTo("#/comments?status=approved");
  await row("Cy");
  await letGo();
  await row("Ann");
  await row("Cy");
  expect(screen.queryByRole("heading", { name: "Bob" })).toBeNull();
});

test("a page of the list that failed to load is still the one to retry", async () => {
  const state = worker([comment("Ann")]);
  state.before = async (path) =>
    path === "comments"
      ? Response.json({ error: { message: "Broken" } }, { status: 500 })
      : undefined;
  window.location.hash = "#/comments?status=pending&offset=20";
  render(<App />);
  await signIn();
  await screen.findByText("Broken");
  expect(window.location.hash).toBe("#/comments?status=pending&offset=20");
  // Once it is known that the list is shorter than that, its last page is shown.
  state.before = async () => undefined;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(window.location.hash).toBe("#/comments?status=pending"));
});

test("figures of one range are never shown as those of another", async () => {
  const state = worker([comment("Ann")]);
  window.location.hash = "#/reports?days=7";
  render(<App />);
  await signIn();
  await screen.findByRole("table");
  state.before = async (path) =>
    path === "report"
      ? Response.json({ error: { message: "Broken" } }, { status: 500 })
      : undefined;
  // The same range again: what is known about it stays.
  fireEvent(document, new Event("visibilitychange"));
  await screen.findByText("Broken");
  screen.getByRole("table");
  goTo("#/reports?days=90");
  await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
  screen.getByText("Broken");
  screen.getByRole("link", { name: "7 days" });
});

test("several at once follow the rules of each comment", async () => {
  const state = worker([
    comment("Ann", { private: true }),
    comment("Bob", { deleted: true, body: "", status: "approved" }),
    comment("Cy", { status: "approved" }),
  ]);
  window.location.hash = "#/comments?status=all";
  render(<App />);
  await signIn();
  await row("Ann");
  // A private comment on its own is read, not published or refused.
  fireEvent.click(screen.getByLabelText("Select the comment by Ann"));
  const one = within(screen.getByRole("region", { name: "1 selected" }));
  one.getByRole("button", { name: "Mark as read" });
  expect(one.queryByRole("button", { name: "Reject" })).toBeNull();
  // Rejecting the empty place of a deleted comment would hide the replies below it.
  fireEvent.click(screen.getByLabelText("Select all"));
  const all = within(screen.getByRole("region", { name: "3 selected" }));
  fireEvent.click(all.getByRole("button", { name: "Reject" }));
  await screen.findByText("1 comment rejected");
  expect(state.calls.filter((call) => call.startsWith("POST"))).toEqual([
    "POST comments/Cy/reject",
  ]);
});

test("without premoderation the list opens on what is public", async () => {
  worker([comment("Ann", { status: "approved" })], false);
  render(<App />);
  await signIn();
  await row("Ann");
  goTo("#/comments?status=pending");
  await screen.findByText("Premoderation is off, so new comments are published right away.");
});

test("the page opens on the report, with its numbers in a table too", async () => {
  worker([comment("Ann")]);
  window.location.hash = "";
  render(<App />);
  await signIn();
  const table = within(await screen.findByRole("table"));
  expect(table.getAllByRole("row")).toHaveLength(4);
  table.getByRole("row", { name: "Thu, Dec 24 3 2 1 0" });
  screen.getByText("3 comments");
  screen.getByText("5 likes");
});
