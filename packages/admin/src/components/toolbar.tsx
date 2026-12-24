import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { useDict } from "../i18n/index.ts";
import { STATUS_FILTERS } from "../lib/api.ts";
import type { ListFilter, StatusFilter } from "../lib/api.ts";
import { commentsHref } from "../lib/route.ts";
import { Actions } from "./actions.tsx";
import type { Action } from "./actions.tsx";

/** Either of the two that follow the checkbox: two lines high on a phone, one elsewhere. */
const TOOLS = "flex min-w-0 flex-1 flex-wrap items-center gap-2";

interface FiltersProps {
  filter: ListFilter;
  counts: Partial<Record<StatusFilter, number>>;
  offersPrivate: boolean;
}

export function Filters({ filter, counts, offersPrivate }: FiltersProps) {
  const t = useDict();
  const { status, page, privateOnly } = filter;
  return (
    <div className={TOOLS}>
      <SegmentedControl
        className="max-w-full justify-start overflow-x-auto"
        render={<nav aria-label={t.list.filter} />}
      >
        {STATUS_FILTERS.map((name) => (
          <SegmentedControlItem
            className="max-sm:px-1.75"
            key={name}
            render={
              <a
                aria-current={name === status ? "page" : undefined}
                href={commentsHref({ status: name, page, privateOnly })}
              >
                {t.status[name]}
                {counts[name] !== undefined && (
                  <span
                    className={`font-normal tabular-nums ${name === "pending" ? "" : "max-sm:hidden"}`}
                  >
                    {counts[name].toLocaleString(t.locale)}
                  </span>
                )}
              </a>
            }
          />
        ))}
      </SegmentedControl>
      {offersPrivate && (
        <Label className="ms-auto font-normal">
          {t.list.privateOnly}
          <Switch
            checked={privateOnly}
            onCheckedChange={(on) => {
              window.location.hash = commentsHref({ status, page, privateOnly: on });
            }}
          />
        </Label>
      )}
    </div>
  );
}

interface SelectionProps {
  count: number;
  /** The status every selected comment has, or "all". */
  status: StatusFilter;
  busy: boolean;
  onAct: (action: Action) => void;
  onClear: () => void;
}

/** What to do with the selected comments. It takes the place of the filters. */
export function Selection({ count, status, busy, onAct, onClear }: SelectionProps) {
  const t = useDict();
  return (
    <section aria-label={t.list.selected(count)} className={TOOLS}>
      <p className="me-2 font-semibold text-sm tabular-nums" role="status">
        {t.list.selected(count)}
      </p>
      <div className="flex gap-2 max-sm:order-1 max-sm:basis-full">
        <Actions
          busy={busy}
          offered={{ approve: status !== "approved", reject: status !== "rejected", remove: true }}
          onAct={onAct}
          variant="outline"
        />
      </div>
      <Button
        className="-me-2.5 ms-auto text-muted-foreground"
        onClick={onClear}
        size="sm"
        variant="ghost"
      >
        {t.list.unselect}
      </Button>
    </section>
  );
}
