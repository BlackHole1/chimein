import type { AdminComment, ChimeinConfig } from "@chimein-js/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { toastManager } from "@/components/ui/toast";
import type { Action } from "../components/actions.tsx";
import { CommentRow } from "../components/comment-row.tsx";
import { DeleteDialog } from "../components/delete-dialog.tsx";
import { LoadError } from "../components/load-error.tsx";
import { Part } from "../components/part.tsx";
import { Filters, Selection } from "../components/toolbar.tsx";
import { explain, useDict } from "../i18n/index.ts";
import { PAGE_SIZE, settle } from "../lib/api.ts";
import type { Api, ListFilter, StatusFilter } from "../lib/api.ts";
import { commentsHref } from "../lib/route.ts";
import { pageUrl } from "../lib/site.ts";
import { useResource } from "../lib/use-resource.ts";

interface Props {
  api: Api;
  config: ChimeinConfig;
  filter: ListFilter;
}

export function Comments({ api, config, filter }: Props) {
  const t = useDict();
  const { status, page, privateOnly, offset } = filter;
  const { data, stale, error, loading, reload } = useResource(
    useCallback(async () => {
      const wanted = { status, page, privateOnly, offset };
      const [found, stats] = await Promise.all([api.list(wanted), api.stats()]);
      return { ...found, stats, filter: wanted };
    }, [api, status, page, privateOnly, offset]),
  );
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [deleting, setDeleting] = useState<Array<AdminComment>>([]);
  /** The list in which the open dialog asks about `deleting`. Null when it is closed. */
  const [askedIn, setAskedIn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLElement>(null);

  // The back button works while the dialog is open. What it asks about is then no longer in view.
  const here = commentsHref(filter);
  if (askedIn !== null && askedIn !== here) {
    setAskedIn(null);
  }

  /** What the comments on show were asked for with. The toolbar shows `filter`, what is asked now. */
  const shown = data?.filter ?? filter;
  const comments = data?.comments ?? [];
  const total = data?.total ?? 0;
  // Comments that are about to be replaced are only to look at.
  const selected = stale ? [] : comments.filter((comment) => picked.has(comment.id));

  useEffect(() => {
    document.title = `chimein: ${t.nav.comments}`;
  }, [t]);

  // The last comments of the last page were dealt with: step back to a page that has some.
  const answered = data !== null && !loading;
  useEffect(() => {
    if (answered && offset > 0 && offset >= total) {
      const last = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1) * PAGE_SIZE;
      window.location.replace(commentsHref({ status, page, privateOnly, offset: last }));
    }
  }, [answered, offset, total, status, page, privateOnly]);

  // Another page of the list starts at its top, for the eyes and for the keyboard.
  const lastOffset = useRef(offset);
  useEffect(() => {
    if (lastOffset.current !== offset) {
      lastOffset.current = offset;
      window.scrollTo(0, 0);
      list.current?.focus({ preventScroll: true });
    }
  }, [offset]);

  const act = async (action: Action, targets: Array<AdminComment>) => {
    setAskedIn(null);
    setBusy(true);
    const ids = targets.map((comment) => comment.id);
    const outcome =
      action === "remove"
        ? await settle(ids, api.remove)
        : await settle(ids, async (id) => {
            await api[action](id);
            return 1;
          });
    const changed = outcome.done.reduce((sum, n) => sum + n, 0);
    if (outcome.error) {
      toastManager.add({
        type: "error",
        title: t.done.failed(outcome.failed),
        description: explain(outcome.error, t),
      });
    }
    if (changed > 0) {
      const done = { approve: t.done.approved, reject: t.done.rejected, remove: t.done.deleted };
      toastManager.add({ type: "success", title: done[action](changed) });
    }
    setPicked(new Set());
    await reload();
    setBusy(false);
    // The button that was pressed is gone with its comment. Keep the keyboard near the list.
    if (document.activeElement === document.body) {
      list.current?.focus();
    }
  };

  const start = (action: Action, targets: Array<AdminComment>) => {
    if (action === "remove") {
      setDeleting(targets);
      setAskedIn(here);
    } else {
      void act(action, targets);
    }
  };

  const pick = (some: Array<AdminComment>, on: boolean) => {
    const next = new Set(picked);
    for (const { id } of some) {
      if (on) {
        next.add(id);
      } else {
        next.delete(id);
      }
    }
    setPicked(next);
  };

  const counts: Partial<Record<StatusFilter, number>> = data
    ? { ...data.stats, all: data.stats.pending + data.stats.approved + data.stats.rejected }
    : {};
  const offersPrivate = config.privateComments || privateOnly || (data?.stats.private ?? 0) > 0;

  const parents = new Map(data?.parents.map((parent) => [parent.id, parent]));
  const totals = new Map(data?.pages.map((entry) => [entry.page, entry.comments]));
  // The page the list is narrowed to keeps its title, and with it the way back, when it is empty.
  const groups = new Map<string, Array<AdminComment>>(
    shown.page === null ? [] : [[shown.page, []]],
  );
  for (const comment of comments) {
    groups.set(comment.page, [...(groups.get(comment.page) ?? []), comment]);
  }

  const link = "text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

  return (
    <main className="mx-auto max-w-5xl px-4 pt-4 pb-28">
      <h1 className="sr-only">{t.nav.comments}</h1>
      {error && (
        <div className="pb-6">
          <LoadError error={error} onRetry={() => void reload()} />
        </div>
      )}
      <div className="sticky top-0 z-10 -mx-4 flex min-h-14 items-center gap-x-3 bg-background px-4 py-2.5">
        <span className="flex h-9.5 items-center self-start sm:h-8.5">
          <Checkbox
            aria-label={t.list.selectAll}
            checked={comments.length > 0 && selected.length === comments.length}
            disabled={stale || comments.length === 0}
            indeterminate={selected.length > 0 && selected.length < comments.length}
            onCheckedChange={(on) => pick(comments, on)}
          />
        </span>
        {selected.length > 0 ? (
          <Selection
            busy={busy}
            onAct={start}
            onClear={() => {
              setPicked(new Set());
              list.current?.focus({ preventScroll: true });
            }}
            selected={selected}
          />
        ) : (
          <Filters counts={counts} filter={filter} offersPrivate={offersPrivate} />
        )}
      </div>

      {data === null && loading && <Placeholder label={t.loading} />}

      {data !== null && (
        <section
          aria-busy={loading}
          aria-label={t.nav.comments}
          className={`outline-none transition-opacity ${loading && !busy ? "opacity-64" : ""}`}
          ref={list}
          tabIndex={-1}
        >
          {[...groups].map(([key, group]) => {
            const all = totals.get(key) ?? group.length;
            const url = pageUrl(key, config.allowedOrigins);
            return (
              <Part
                aside={
                  <>
                    {shown.page === null && all > group.length && (
                      <a className={link} href={commentsHref({ ...shown, page: key, offset: 0 })}>
                        {t.list.seeAll(all)}
                      </a>
                    )}
                    {shown.page !== null && (
                      <a className={link} href={commentsHref({ ...shown, page: null, offset: 0 })}>
                        {t.list.clearPage}
                      </a>
                    )}
                    {url !== null && (
                      <a className={link} href={url} rel="noreferrer" target="_blank">
                        {t.list.openPage}
                      </a>
                    )}
                  </>
                }
                key={key}
                note={t.list.onPage(shown.page === null ? group.length : total, shown.status)}
                title={key}
              >
                <ul>
                  {group.map((comment) => (
                    <CommentRow
                      busy={busy}
                      comment={comment}
                      key={comment.id}
                      onAct={start}
                      onSelect={(on) => pick([comment], on)}
                      parent={parents.get(comment.replyToId ?? "")}
                      selected={picked.has(comment.id)}
                      showStatus={shown.status === "all"}
                      stale={stale}
                    />
                  ))}
                </ul>
              </Part>
            );
          })}
          {comments.length === 0 && (
            <Nothing premoderation={config.premoderation} status={shown.status} />
          )}
        </section>
      )}

      {total > PAGE_SIZE && (
        <nav className="flex items-center justify-between gap-3 border-t pt-4 text-sm">
          <span className="text-muted-foreground tabular-nums">
            {t.list.range(shown.offset + 1, shown.offset + comments.length, total)}
          </span>
          <span className="flex gap-2">
            <Turn
              filter={{ ...shown, offset: Math.max(0, shown.offset - PAGE_SIZE) }}
              off={shown.offset === 0}
            >
              {t.list.previous}
            </Turn>
            <Turn
              filter={{ ...shown, offset: shown.offset + PAGE_SIZE }}
              off={shown.offset + PAGE_SIZE >= total}
            >
              {t.list.next}
            </Turn>
          </span>
        </nav>
      )}

      <DeleteDialog
        count={deleting.length}
        list={list}
        onClose={() => setAskedIn(null)}
        onConfirm={() => {
          // The button can still be pressed while the dialog fades out.
          if (askedIn !== null) {
            void act("remove", deleting);
          }
        }}
        open={askedIn !== null}
      />
    </main>
  );
}

/** One step through the list. At either end it is a button that does nothing, not a link. */
function Turn({
  filter,
  off,
  children,
}: {
  filter: ListFilter;
  off: boolean;
  children: React.ReactNode;
}) {
  return off ? (
    <Button disabled size="sm" variant="outline">
      {children}
    </Button>
  ) : (
    <Button render={<a href={commentsHref(filter)} />} size="sm" variant="outline">
      {children}
    </Button>
  );
}

function Nothing({ status, premoderation }: { status: StatusFilter; premoderation: boolean }) {
  const t = useDict();
  const queue = status === "pending";
  const hint = queue ? !premoderation && t.empty.unmoderated : t.empty.otherHint;
  return (
    <Empty className="py-20">
      <EmptyHeader>
        <EmptyTitle className="text-base">{queue ? t.empty.pending : t.empty.other}</EmptyTitle>
        {hint !== false && <EmptyDescription>{hint}</EmptyDescription>}
      </EmptyHeader>
    </Empty>
  );
}

function Placeholder({ label }: { label: string }) {
  return (
    <div aria-label={label} className="grid gap-6 pt-9" role="status">
      {["w-1/2", "w-2/3", "w-2/5", "w-3/5"].map((width) => (
        <div className="flex items-center gap-3" key={width}>
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className={`h-5 ${width}`} />
        </div>
      ))}
    </div>
  );
}
