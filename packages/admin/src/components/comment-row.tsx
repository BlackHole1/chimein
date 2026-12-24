import type { AdminComment } from "@chimein-js/core";
import { HeartIcon, LockIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useDict } from "../i18n/index.ts";
import { ago } from "../lib/time.ts";
import { Actions } from "./actions.tsx";
import type { Action } from "./actions.tsx";
import { Avatar } from "./avatar.tsx";

/** Longer than this, or with more lines, a comment starts folded. */
const LONG = { characters: 600, lines: 8 };

interface Props {
  comment: AdminComment;
  /** What it replies to. Undefined when that is gone. */
  parent: AdminComment | undefined;
  selected: boolean;
  busy: boolean;
  /** Set when the list mixes comments of every status. */
  showStatus: boolean;
  onSelect: (selected: boolean) => void;
  onAct: (action: Action) => void;
}

/** The checkbox, the avatar, the name and the actions share one line, 2rem high. */
export function CommentRow(props: Props) {
  const { comment, parent, selected, busy, showStatus, onSelect, onAct } = props;
  const t = useDict();
  const name = comment.name ?? t.list.anonymous;
  // Nothing is left of a deleted comment to judge.
  const judged = !comment.deleted;
  return (
    <li className="relative grid grid-cols-[auto_auto_1fr] gap-x-3 border-t py-3 before:absolute before:-inset-x-3 before:inset-y-0 before:-z-1 first:border-t-0 has-data-checked:before:bg-muted/64 sm:grid-cols-[auto_auto_1fr_auto]">
      <span className="flex h-8 items-center">
        <Checkbox aria-label={t.list.select(name)} checked={selected} onCheckedChange={onSelect} />
      </span>
      <Avatar className="size-8" name={comment.name} />
      <div className="flex min-h-8 min-w-0 items-center">
        <Meta comment={comment} name={name} showStatus={showStatus} />
      </div>
      <div className="col-span-2 col-start-2 min-w-0 pb-1 sm:col-span-1 sm:col-start-3">
        {comment.replyToId !== null && <Quote parent={parent} />}
        {comment.deleted ? (
          <p className="text-muted-foreground text-sm leading-relaxed">{t.list.deleted}</p>
        ) : (
          <Body comment={comment} />
        )}
      </div>
      <div className="col-span-2 col-start-2 -ms-2.5 flex h-8 items-center sm:col-span-1 sm:col-start-4 sm:row-start-1 sm:-me-2.5 sm:ms-3">
        <Actions
          asRead={comment.private}
          busy={busy}
          offered={{
            approve: judged && comment.status !== "approved",
            // A private comment is not public either way, so there is nothing to refuse.
            reject: judged && comment.status !== "rejected" && !comment.private,
            remove: true,
          }}
          onAct={onAct}
          variant="ghost"
        />
      </div>
    </li>
  );
}

function Meta({
  comment,
  name,
  showStatus,
}: {
  comment: AdminComment;
  name: string;
  showStatus: boolean;
}) {
  const t = useDict();
  const time = new Date(comment.createdAt);
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 text-muted-foreground text-xs">
      <h3 className="wrap-anywhere font-semibold text-foreground text-sm">{name}</h3>
      {comment.email !== null && (
        <a
          className="max-w-full truncate hover:underline max-sm:order-last max-sm:basis-full"
          href={`mailto:${encodeURIComponent(comment.email).replace("%40", "@")}`}
        >
          {comment.email}
        </a>
      )}
      <time
        dateTime={time.toISOString()}
        title={time.toLocaleString(t.locale, { dateStyle: "full", timeStyle: "short" })}
      >
        {ago(comment.createdAt, t.locale)}
      </time>
      {comment.likes > 0 && (
        <span className="inline-flex items-baseline gap-1 tabular-nums">
          <HeartIcon aria-hidden="true" className="size-3 translate-y-0.5" />
          <span aria-hidden="true">{comment.likes.toLocaleString(t.locale)}</span>
          <span className="sr-only">{t.list.likes(comment.likes)}</span>
        </span>
      )}
      {comment.private && (
        <Badge variant="outline">
          <LockIcon aria-hidden="true" />
          {t.list.private}
        </Badge>
      )}
      {showStatus && <Status status={comment.status} />}
    </div>
  );
}

/** Colored only when something is out of the ordinary: most comments are approved. */
function Status({ status }: { status: AdminComment["status"] }) {
  const t = useDict();
  return status === "approved" ? (
    <span>{t.status.approved}</span>
  ) : (
    <Badge variant={status === "pending" ? "warning" : "error"}>{t.status[status]}</Badge>
  );
}

function Body({ comment }: { comment: AdminComment }) {
  const t = useDict();
  const [open, setOpen] = useState(false);
  const long =
    comment.body.length > LONG.characters || comment.body.split("\n").length > LONG.lines;
  return (
    <>
      <p
        className={`wrap-anywhere whitespace-pre-wrap text-pretty text-sm leading-relaxed ${long && !open ? "line-clamp-6" : ""}`}
        lang={comment.locale ?? undefined}
      >
        {comment.body}
      </p>
      {long && (
        <Button
          aria-expanded={open}
          className="px-0 text-muted-foreground"
          onClick={() => setOpen(!open)}
          size="sm"
          variant="link"
        >
          {open ? t.list.less : t.list.more}
        </Button>
      )}
    </>
  );
}

/** What a reply answers, on one line until it is pressed: a reply is hard to judge without it. */
function Quote({ parent }: { parent: AdminComment | undefined }) {
  const t = useDict();
  const [open, setOpen] = useState(false);
  const line =
    "mb-1 flex max-w-full items-start gap-1.5 text-start text-muted-foreground text-xs leading-5";
  if (parent === undefined) {
    return <p className={line}>{t.list.parentGone}</p>;
  }
  const name = parent.name ?? t.list.anonymous;
  return (
    <button
      aria-expanded={open}
      className={`${line} cursor-pointer rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring`}
      onClick={() => setOpen(!open)}
      type="button"
    >
      <span className="max-w-1/2 shrink-0 truncate">{t.list.replyTo(name)}</span>
      {parent.status !== "approved" && (
        <span className="shrink-0">({t.status[parent.status]})</span>
      )}
      <span
        className={`min-w-0 ${open ? "wrap-anywhere whitespace-pre-wrap" : "truncate"}`}
        lang={parent.deleted ? undefined : (parent.locale ?? undefined)}
      >
        {parent.deleted ? t.list.deleted : parent.body}
      </span>
    </button>
  );
}
