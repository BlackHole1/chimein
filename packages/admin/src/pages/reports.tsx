import type { AdminReport, AdminStats } from "@chimein-js/core";
import { useCallback, useEffect } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { DayChart, received } from "../components/day-chart.tsx";
import { LoadError } from "../components/load-error.tsx";
import { Part } from "../components/part.tsx";
import { useDict } from "../i18n/index.ts";
import type { Api } from "../lib/api.ts";
import { commentsHref, RANGES, reportsHref } from "../lib/route.ts";
import type { Range } from "../lib/route.ts";
import { useResource } from "../lib/use-resource.ts";

export function Reports({ api, days }: { api: Api; days: Range }) {
  const t = useDict();
  const { data, error, loading, reload } = useResource(
    useCallback(async () => {
      const [report, stats] = await Promise.all([api.report(days), api.stats()]);
      return { report, stats };
    }, [api, days]),
  );

  useEffect(() => {
    document.title = `chimein: ${t.nav.reports}`;
  }, [t]);

  return (
    <main className="mx-auto max-w-5xl px-4 pt-4 pb-28">
      <h1 className="sr-only">{t.nav.reports}</h1>
      {error && (
        <div className="mb-4">
          <LoadError error={error} onRetry={() => void reload()} />
        </div>
      )}
      <div
        aria-busy={loading}
        className={`transition-opacity ${loading && data !== null ? "opacity-64" : ""}`}
      >
        {(data !== null || loading) && (
          <Part title={t.report.totals}>
            {data === null ? (
              <Skeleton className="my-4 h-14 max-sm:h-44" />
            ) : (
              <Totals stats={data.stats} />
            )}
          </Part>
        )}
        {/* Stays when a range could not be loaded, as another one may work. */}
        <Part
          aside={
            <SegmentedControl render={<nav aria-label={t.report.range} />}>
              {RANGES.map((range) => (
                <SegmentedControlItem
                  key={range}
                  render={
                    <a aria-current={range === days ? "page" : undefined} href={reportsHref(range)}>
                      {t.report.days(range)}
                    </a>
                  }
                />
              ))}
            </SegmentedControl>
          }
          title={t.report.chart}
        >
          {data !== null && <Period report={data.report} />}
          {data === null && loading && (
            <div aria-label={t.loading} role="status">
              <Skeleton className="my-4 h-72" />
            </div>
          )}
        </Part>
      </div>
    </main>
  );
}

function Totals({ stats }: { stats: AdminStats }) {
  const t = useDict();
  const items = [
    { label: t.status.pending, value: stats.pending, href: commentsHref({ status: "pending" }) },
    { label: t.status.approved, value: stats.approved, href: commentsHref({ status: "approved" }) },
    { label: t.status.rejected, value: stats.rejected, href: commentsHref({ status: "rejected" }) },
    {
      label: t.report.private,
      value: stats.private,
      href: commentsHref({ status: "all", privateOnly: true }),
    },
    { label: t.report.pages, value: stats.pages },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5 py-4 sm:grid-cols-5">
      {items.map(({ label, value, href }) => (
        <div className="flex flex-col gap-1" key={label}>
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="font-semibold text-2xl">
            {href === undefined ? (
              value.toLocaleString(t.locale)
            ) : (
              <a className="underline-offset-4 hover:underline" href={href}>
                {value.toLocaleString(t.locale)}
              </a>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Period({ report }: { report: AdminReport }) {
  const t = useDict();
  const total = report.days.reduce((sum, day) => sum + received(day), 0);
  const most = report.pages[0]?.comments ?? 0;
  return (
    <div className={`grid ${report.pages.length > 0 ? "lg:grid-cols-[1fr_19rem]" : ""}`}>
      <div className="min-w-0 py-4 lg:pe-6">
        <p className="flex flex-wrap items-baseline gap-x-3 text-muted-foreground text-xs">
          <span className="font-semibold text-foreground text-sm">{t.report.comments(total)}</span>
          <span>{t.report.replies(report.replies)}</span>
          <span>{t.report.likes(report.likes)}</span>
        </p>
        <div className="mt-6">
          {total === 0 ? (
            <p className="py-10 text-center text-muted-foreground text-sm">{t.report.quiet}</p>
          ) : (
            <DayChart days={report.days} />
          )}
        </div>
      </div>
      {report.pages.length > 0 && (
        <div className="min-w-0 py-4 max-lg:border-t lg:border-s lg:ps-6">
          <h3 className="font-semibold text-sm">{t.report.topPages}</h3>
          <ol className="mt-6 flex flex-col gap-3 text-sm">
            {report.pages.map(({ page, comments }) => (
              <li key={page}>
                <div className="flex justify-between gap-4">
                  <a
                    className="min-w-0 truncate underline-offset-4 hover:underline"
                    href={commentsHref({ status: "all", page })}
                  >
                    {page}
                  </a>
                  <span className="text-muted-foreground tabular-nums">
                    {comments.toLocaleString(t.locale)}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-1.5 h-1 rounded-e-sm bg-chart"
                  style={{ width: `${(comments / most) * 100}%` }}
                />
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
