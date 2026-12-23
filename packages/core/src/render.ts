import { localeSettings } from "./config.ts";
import type { LocaleSettings, PublicConfig } from "./config.ts";
import { format } from "./i18n.ts";
import { buildTree, revision } from "./tree.ts";
import type { CommentNode } from "./tree.ts";
import type { PublicComment } from "./types.ts";
import { EMAIL_MAX_LENGTH, NAME_MAX_LENGTH } from "./validate.ts";

/** How the section looks. None of it changes the markup inside, only attributes on the section. */
export interface Appearance {
  /** Layout. One of the built-in themes, "plaintext" when left out. */
  theme?: string | null;
  /** Pins one palette, whatever color scheme the page is in. */
  palette?: string | null;
  /** Palette for a light page. The stylesheet defaults to "github-light". */
  light?: string | null;
  /** Palette for a dark page. The stylesheet defaults to "github-dark". */
  dark?: string | null;
  /** Paints the palette's own background behind the section instead of sitting on the page's. */
  boxed?: boolean | null;
}

export interface RenderOptions extends Appearance {
  page: string;
  /** Origin of the chimein Worker. Written into the markup so the widget knows where to talk to. */
  api?: string;
  /** BCP 47 tag of the page. Falls back to config.defaultLocale. */
  locale?: string | null;
  /** Heading level of the section title. Defaults to 2. */
  headingLevel?: 2 | 3 | 4;
  /**
   * False hides the delete button on this site only. The Worker still accepts deletions until
   * selfDelete is turned off in its own config.
   */
  selfDelete?: boolean | null;
}

export interface RenderContext {
  config: PublicConfig;
  settings: LocaleSettings;
  byId: Map<string, PublicComment>;
}

const ESCAPES = new Map([
  ["&", "&amp;"],
  ["<", "&lt;"],
  [">", "&gt;"],
  ['"', "&quot;"],
  ["'", "&#39;"],
]);

export function escapeHtml(text: string): string {
  return text.replaceAll(/[&<>"']/g, (char) => ESCAPES.get(char) ?? char);
}

const URL_IN_ESCAPED_TEXT = /https?:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)\S)+/g;
const TRAILING_PUNCTUATION = /[.,!?:;)\]。，！？：；）」』]+$/;

/** Comment bodies are plain text: escaped, split into paragraphs, with bare URLs turned into nofollow links. */
export function renderBody(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => {
      const html = escapeHtml(paragraph).replaceAll(URL_IN_ESCAPED_TEXT, (match) => {
        const tail = match.match(TRAILING_PUNCTUATION)?.[0] ?? "";
        const url = tail ? match.slice(0, -tail.length) : match;
        return `<a href="${url}" rel="ugc nofollow noopener" target="_blank">${url}</a>${tail}`;
      });
      return `<p>${html.replaceAll("\n", "<br>")}</p>`;
    })
    .join("");
}

/** Fingerprint of everything that shapes the form, so the widget can tell when baked HTML is outdated. */
export function configRevision(config: PublicConfig, locale: string): string {
  const text = JSON.stringify([config, locale]);
  let hash = 0x81_1c_9d_c5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01_00_01_93);
  }
  return (hash >>> 0).toString(36);
}

export function createContext(
  config: PublicConfig,
  comments: Array<PublicComment>,
  locale?: string | null,
): RenderContext {
  return {
    config,
    settings: localeSettings(config, locale),
    byId: new Map(comments.map((comment) => [comment.id, comment])),
  };
}

const HEART =
  '<svg class="chimein-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M12 20.5S4.5 15.9 4.5 10.3A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z"/></svg>';

function initial(name: string | null): string {
  if (!name) {
    return "";
  }
  const first = Array.from(name.trim())[0] ?? "";
  return first.toUpperCase();
}

/** Stable 0-359 hue per author so themes can tint avatars without any image request. */
function hue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (Math.imul(hash, 31) + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

function formatDate(ms: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(ms);
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function renderComment(node: CommentNode, ctx: RenderContext): string {
  const { config, settings } = ctx;
  const s = settings.strings;
  const deleted = node.deleted === true;
  // Nobody wrote the placeholder: it has no author to mark up, and no initial in its avatar.
  const name = deleted ? s.deletedAuthor : (node.name ?? s.anonymous);
  const iso = new Date(node.createdAt).toISOString();
  // What only the author sees, and why: a rejected comment says so even when it was private.
  const state =
    node.status === "rejected"
      ? "rejected"
      : node.private
        ? "private"
        : node.status === "pending"
          ? "pending"
          : null;
  const own = state !== null;
  const replyTarget =
    node.replyToId && node.replyToId !== node.parentId ? ctx.byId.get(node.replyToId) : undefined;

  const labels = {
    pending: { text: s.pending, note: s.pendingNote },
    rejected: { text: s.rejected, note: s.rejectedNote },
    private: { text: s.private, note: s.privateNote },
  };
  const badge = state
    ? `<span class="chimein-badge" data-status="${state}" title="${escapeHtml(
        labels[state].note,
      )}">${escapeHtml(labels[state].text)}</span>`
    : "";

  const mention = replyTarget
    ? `<a class="chimein-mention" href="#chimein-${replyTarget.id}">@${escapeHtml(
        replyTarget.name ?? s.anonymous,
      )}</a> `
    : "";

  const actions: Array<string> = [];
  if (!own && !deleted && config.likes) {
    actions.push(
      `<button type="button" class="chimein-action chimein-like" data-action="like" aria-pressed="false" aria-label="${escapeHtml(
        s.like,
      )}">${HEART}<span class="chimein-like-count">${node.likes > 0 ? node.likes : ""}</span></button>`,
    );
  }
  if (!own && !deleted && config.maxDepth > 1) {
    actions.push(
      `<button type="button" class="chimein-action chimein-reply" data-action="reply">${escapeHtml(s.reply)}</button>`,
    );
  }
  if (state === "rejected" || state === "private") {
    actions.push(
      `<button type="button" class="chimein-action chimein-dismiss" data-action="dismiss">${escapeHtml(s.dismiss)}</button>`,
    );
  }
  // Baked into every comment and hidden: only the browser that wrote one holds its token, and shows it.
  if (!deleted && config.selfDelete) {
    actions.push(
      `<button type="button" class="chimein-action chimein-delete" data-action="delete" hidden>${escapeHtml(s.delete)}</button>`,
    );
  }
  const text = deleted
    ? `<div class="chimein-text chimein-deleted"><p>${escapeHtml(s.deleted)}</p></div>`
    : `<div class="chimein-text" itemprop="text">${mention ? renderBody(node.body).replace("<p>", `<p>${mention}`) : renderBody(node.body)}</div>`;

  const replies =
    node.replies.length > 0
      ? `<ol class="chimein-replies">${node.replies.map((reply) => renderComment(reply, ctx)).join("")}</ol>`
      : "";

  return (
    `<li class="chimein-comment" id="chimein-${node.id}" data-id="${node.id}" data-depth="${node.depth}"` +
    (state ? ` data-status="${state}"` : "") +
    (deleted ? " data-deleted" : "") +
    (node.parentId ? ' itemprop="comment"' : "") +
    ' itemscope itemtype="https://schema.org/Comment">' +
    '<article class="chimein-item">' +
    `<span class="chimein-avatar" style="--chimein-avatar-hue:${hue(name)}" aria-hidden="true">${escapeHtml(initial(node.name))}</span>` +
    '<div class="chimein-main">' +
    '<header class="chimein-meta">' +
    (deleted
      ? `<span class="chimein-author">${escapeHtml(name)}</span>`
      : `<span class="chimein-author" itemprop="author" itemscope itemtype="https://schema.org/Person"><span itemprop="name">${escapeHtml(name)}</span></span>`) +
    `<a class="chimein-time" href="#chimein-${node.id}"><time itemprop="dateCreated" datetime="${iso}">${escapeHtml(formatDate(node.createdAt, settings.locale))}</time></a>` +
    badge +
    "</header>" +
    text +
    (actions.length > 0 ? `<footer class="chimein-actions">${actions.join("")}</footer>` : "") +
    "</div>" +
    "</article>" +
    replies +
    "</li>"
  );
}

export function renderList(comments: Array<PublicComment>, ctx: RenderContext): string {
  const tree = buildTree(comments, ctx.config.sort);
  const s = ctx.settings.strings;
  const body =
    tree.length > 0
      ? tree.map((node) => renderComment(node, ctx)).join("")
      : `<li class="chimein-empty">${escapeHtml(s.empty)}</li>`;
  return `<ol class="chimein-list" data-chimein-list data-rev="${revision(comments)}">${body}</ol>`;
}

export function renderForm(ctx: RenderContext, replyTo?: PublicComment): string {
  const { config, settings } = ctx;
  const s = settings.strings;
  const base = replyTo ? s.replyPlaceholder : s.placeholder;
  const placeholder =
    settings.showMinWordsHint && settings.minWords > 0
      ? `${base} (${format(s.minWordsHint, { n: settings.minWords })})`
      : base;

  const field = (key: "name" | "email", label: string, attrs: string, note?: string): string => {
    const mode = config.fields[key];
    if (mode === "hidden") {
      return "";
    }
    const hints = [mode === "optional" ? s.optional : "", note ?? ""].filter(Boolean).join(", ");
    return (
      '<label class="chimein-field">' +
      `<span class="chimein-label">${escapeHtml(label)}${hints ? ` <span class="chimein-hint">${escapeHtml(hints)}</span>` : ""}</span>` +
      `<input class="chimein-input" name="${key}" ${attrs}${mode === "required" ? " required" : ""} placeholder="${escapeHtml(
        hints ? `${label} (${hints})` : label,
      )}">` +
      "</label>"
    );
  };

  const fields =
    field("name", s.name, `type="text" autocomplete="name" maxlength="${NAME_MAX_LENGTH}"`) +
    field(
      "email",
      s.email,
      `type="email" autocomplete="email" maxlength="${EMAIL_MAX_LENGTH}"`,
      s.emailNote,
    );

  return (
    `<form class="chimein-form" data-chimein-form novalidate${replyTo ? ` data-reply-to="${replyTo.id}"` : ""}>` +
    (replyTo
      ? `<p class="chimein-replying">${escapeHtml(format(s.replyingTo, { name: replyTo.name ?? s.anonymous }))}</p>`
      : "") +
    `<textarea class="chimein-textarea" name="body" rows="${replyTo ? 3 : 4}" maxlength="${config.maxLength}" required aria-label="${escapeHtml(base)}" placeholder="${escapeHtml(placeholder)}"></textarea>` +
    (fields ? `<div class="chimein-fields">${fields}</div>` : "") +
    (config.privateComments
      ? `<label class="chimein-check"><input class="chimein-checkbox" type="checkbox" name="private" value="1"><span>${escapeHtml(s.privateLabel)}</span></label>`
      : "") +
    '<input class="chimein-hp" type="text" name="website" tabindex="-1" autocomplete="off" hidden>' +
    '<div class="chimein-form-footer">' +
    '<p class="chimein-error" role="alert" hidden></p>' +
    (replyTo
      ? `<button type="button" class="chimein-button chimein-button-ghost" data-action="cancel">${escapeHtml(s.cancel)}</button>`
      : "") +
    `<button type="submit" class="chimein-button">${escapeHtml(s.submit)}</button>` +
    "</div>" +
    (replyTo ? "" : `<noscript><p class="chimein-note">${escapeHtml(s.noscript)}</p></noscript>`) +
    "</form>"
  );
}

const WEBSITE = "https://chimein.bugs.cc/";

/** The link under the comments. It is nofollow: a link that many sites repeat is not a recommendation. */
function renderCredit({ config, settings }: RenderContext): string {
  return config.credit
    ? `<p class="chimein-credit"><a href="${WEBSITE}" rel="nofollow noopener" target="_blank">${escapeHtml(settings.strings.credit)}</a></p>`
    : "";
}

/** Number of comments everyone can see. The visitor's own unapproved comments do not count. */
export function countPublic(comments: Array<PublicComment>): number {
  return comments.filter((comment) => comment.status === undefined && !comment.private).length;
}

/** Renders the complete comment section. The same function produces the build-time HTML and the live widget DOM. */
const APPEARANCE_NAMES = ["theme", "palette", "light", "dark"] as const;

/** The data-chimein-* attributes for the given appearance, ready to join into a tag. */
export function appearanceAttributes(appearance: Appearance): Array<string> {
  const attrs: Array<string> = [];
  for (const name of APPEARANCE_NAMES) {
    const value = appearance[name];
    if (value) {
      attrs.push(`data-chimein-${name}="${escapeHtml(value)}"`);
    }
  }
  if (appearance.boxed) {
    attrs.push("data-chimein-boxed");
  }
  return attrs;
}

/** Attributes for what the site itself switched off, whatever the Worker allows. */
export function behaviorAttributes(options: Pick<RenderOptions, "selfDelete">): Array<string> {
  return options.selfDelete === false ? ['data-self-delete="off"'] : [];
}

export function renderSection(
  data: { config: PublicConfig; comments: Array<PublicComment> },
  options: RenderOptions,
): string {
  const ctx = createContext(data.config, data.comments, options.locale);
  const level = options.headingLevel ?? 2;
  const attrs = [
    'class="chimein"',
    "data-chimein",
    `data-page="${escapeHtml(options.page)}"`,
    options.api ? `data-api="${escapeHtml(options.api)}"` : "",
    ...appearanceAttributes(options),
    ...behaviorAttributes(options),
    `data-form="${data.config.formPosition}"`,
    `data-config-rev="${configRevision(data.config, ctx.settings.locale)}"`,
    // Only claim a language the caller asked for. Otherwise the widget takes the page's own.
    options.locale ? `lang="${escapeHtml(ctx.settings.locale)}"` : "",
  ].filter(Boolean);
  const header =
    '<header class="chimein-header">' +
    `<h${level} class="chimein-title">${escapeHtml(ctx.settings.strings.title)}</h${level}>` +
    `<span class="chimein-count" data-chimein-count>${countPublic(data.comments) || ""}</span>` +
    "</header>";
  const form = renderForm(ctx);
  const list = renderList(data.comments, ctx);
  const body = data.config.formPosition === "bottom" ? list + form : form + list;
  return `<section ${attrs.join(" ")}>${header}${body}${renderCredit(ctx)}</section>`;
}
