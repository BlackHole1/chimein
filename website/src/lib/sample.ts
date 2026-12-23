// The conversation the demos start from, in the language of the page. It is the one the pictures
// in docs/assets are drawn from, so the site and the README show the same thread.
import { renderSection, resolveConfig, toPublicConfig } from "@chimein-js/core";
import type { Appearance, PublicComment, UserConfig } from "@chimein-js/core";
import { copies } from "../../../design/locales.ts";
import { comments, translate } from "../../../design/sample.ts";

export const DEMO_PAGE = "/blog/comments/";

/** Public comments only: the two that show a visitor's own states belong to the pictures. */
export function conversation(locale: string): Array<PublicComment> {
  const copy = copies.find((item) => item.locale === locale);
  return (copy ? translate(copy.bodies) : comments).filter(
    (comment) => comment.status === undefined,
  );
}

function own(id: string | null): string | null {
  return id === null ? null : `own-${id}`;
}

/** A shorter thread for the moderation demo. Its own ids, since both live on one page. */
export function ownerConversation(locale: string): Array<PublicComment> {
  return conversation(locale)
    .filter((comment) => ["a1", "a2"].includes(comment.id))
    .map((comment) => ({
      ...comment,
      id: `own-${comment.id}`,
      parentId: own(comment.parentId),
      replyToId: own(comment.replyToId),
    }));
}

/**
 * The section as a build would bake it, minus the attribute the widget looks for when it loads.
 * The scripts of the site attach it themselves, once the Worker in the page is running.
 */
export function baked(
  locale: string,
  comments: Array<PublicComment>,
  appearance: Appearance = {},
  config: UserConfig = {},
): string {
  return renderSection(
    { config: toPublicConfig(resolveConfig(config)), comments },
    { page: DEMO_PAGE, locale, ...appearance },
  ).replace(" data-chimein ", " ");
}

/** A section to look at only, so it carries no ids and no structured data. Many fit on one page. */
export function still(locale: string, theme: string): string {
  const thread = conversation(locale).filter((comment) => ["a1", "a2"].includes(comment.id));
  return baked(locale, thread, { theme }).replaceAll(
    / (?:id|for|aria-describedby|itemprop|itemtype|data-chimein-form|data-api)="[^"]*"| itemscope/g,
    "",
  );
}
