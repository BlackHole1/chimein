// The conversation every preview is drawn from, and the states the widget produces at runtime.
import {
  createContext,
  renderForm,
  renderSection,
  resolveConfig,
  toPublicConfig,
} from "../packages/core/src/index.ts";
import type { Appearance, PublicComment } from "../packages/core/src/index.ts";

const PAGE = "/blog/comments/";

const day = (d: number, h = 9) => Date.UTC(2026, 11, d, h);
const c = (id: string, patch: Partial<PublicComment>): PublicComment => ({
  id,
  page: PAGE,
  parentId: null,
  replyToId: null,
  depth: 0,
  name: null,
  body: "",
  likes: 0,
  createdAt: day(2),
  ...patch,
});

export const comments: Array<PublicComment> = [
  c("a1", {
    name: "Maya Lindqvist",
    likes: 12,
    body: "Agreed. I kept comments off for three years. I turned them back on last month, and the first one I got pointed out a factual error in the post.\n\nNobody tells you that by email.",
  }),
  c("a2", {
    name: "Anton",
    parentId: "a1",
    replyToId: "a1",
    depth: 1,
    likes: 5,
    createdAt: day(2, 13),
    body: "This is exactly the point. A public correction helps the next reader too, not only the author.",
  }),
  c("a3", {
    name: "Maya Lindqvist",
    parentId: "a2",
    replyToId: "a2",
    depth: 2,
    likes: 2,
    createdAt: day(3),
    body: "And once it is fixed, the comment becomes part of the article.",
  }),
  c("a4", {
    name: "Tomás",
    parentId: "a2",
    replyToId: "a3",
    depth: 2,
    createdAt: day(3, 15),
    body: "Same here. I now add a line to the post thanking whoever caught it.",
  }),
  c("a5", {
    parentId: "a1",
    replyToId: "a1",
    depth: 1,
    likes: 1,
    createdAt: day(4),
    body: "What about spam, though? Spam is what made me turn mine off.",
  }),
  c("a6", {
    name: "Priya",
    parentId: "a5",
    replyToId: "a5",
    depth: 2,
    likes: 7,
    createdAt: day(4, 11),
    body: "Premoderation is enough. A look at the queue once a day is far less work than writing a post. The original essay: https://medv.io/blog/your-personal-blog-should-have-comments",
  }),
  c("b1", {
    name: "Mei Tanaka",
    likes: 4,
    createdAt: day(9),
    body: "Switched away from a hosted widget last year. Pages load faster and I finally own the data.",
  }),
  c("p1", {
    name: "Sam",
    status: "pending",
    createdAt: day(21),
    body: "First comment here, trying out the moderation flow.",
  }),
  c("r1", { name: "Sam", status: "rejected", createdAt: day(20), body: "test test" }),
];

/** The comment the flow picture follows from the form to the page. Its id is as long as a real one,
    and its body is the note of each language in locales.ts. */
export const traveller: PublicComment = c("k3v9qd7m2x8wb4tz1hcs", {
  name: "Mei Tanaka",
  createdAt: day(9),
});

const config = toPublicConfig(resolveConfig({}));

/** The conversation with the bodies of another language (see locales.ts). */
export function translate(bodies: Record<string, string>): Array<PublicComment> {
  return comments.map((comment) => ({ ...comment, body: bodies[comment.id] ?? comment.body }));
}

/** A section in the states the widget produces at runtime: one like given, one reply form open. */
export function thread(
  list: Array<PublicComment>,
  appearance: Appearance,
  replyTo?: string,
  locale = "en",
): string {
  let section = renderSection(
    { config, comments: list },
    { page: PAGE, locale, boxed: true, ...appearance },
  );
  section = section.replace(
    /(id="chimein-a6"[\s\S]*?data-action="like" aria-pressed=)"false"/,
    '$1"true"',
  );
  const target = list.find((comment) => comment.id === replyTo);
  if (target) {
    section = section.replace(
      new RegExp(`(id="chimein-${target.id}"[\\s\\S]*?</article>)`),
      `$1${renderForm(createContext(config, list, locale), target)}`,
    );
  }
  return section;
}

// What 0.2 added: a comment the visitor can delete, one waiting for the second click, a private
// one, and the place a deleted comment keeps for its replies. Not part of the pictures.
const stateComments: Array<PublicComment> = [
  c("s1", {
    name: "Sam",
    likes: 3,
    createdAt: day(18),
    body: "My own comment, public. This browser has its token, so it can be deleted.",
  }),
  c("s2", {
    name: "Sam",
    parentId: "s1",
    replyToId: "s1",
    depth: 1,
    createdAt: day(18, 14),
    body: "The first click on delete asks once more.",
  }),
  c("s3", { deleted: true, createdAt: day(19) }),
  c("s4", {
    name: "Priya",
    parentId: "s3",
    replyToId: "s3",
    depth: 1,
    likes: 1,
    createdAt: day(19, 12),
    body: "The comment above was deleted by its author. This reply stays where it was.",
  }),
  c("s5", {
    name: "Sam",
    private: true,
    status: "approved",
    createdAt: day(20),
    body: "A typo in the second paragraph: recieve. No need to publish this.",
  }),
];

const privateConfig = toPublicConfig(resolveConfig({ privateComments: true }));

/** The section as the widget leaves it for a visitor who owns three of the comments. */
export function states(appearance: Appearance): string {
  const section = renderSection(
    { config: privateConfig, comments: stateComments },
    { page: PAGE, boxed: true, ...appearance },
  );
  const context = createContext(privateConfig, stateComments, "en");
  const strings = context.settings.strings;
  const answered = stateComments.find((comment) => comment.id === "s4");
  return ["s1", "s2", "s5"]
    .reduce(
      (html, id) =>
        html.replace(new RegExp(`(id="chimein-${id}"[\\s\\S]*?data-action="delete") hidden`), "$1"),
      section,
    )
    .replace(
      new RegExp(`(id="chimein-s2"[\\s\\S]*?data-action="delete")>${strings.delete}<`),
      `$1 data-armed="1">${strings.deleteConfirm}<`,
    )
    .replace(
      /(id="chimein-s4"[\s\S]*?<\/article>)/,
      `$1${answered ? renderForm(context, answered) : ""}`,
    );
}
