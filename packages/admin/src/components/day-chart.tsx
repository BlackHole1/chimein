import type { CommentStatus, ReportDay } from "@chimein-js/core";
import { useState } from "react";
import type { KeyboardEvent } from "react";
import { useDict } from "../i18n/index.ts";
import { axisTop } from "../lib/scale.ts";

const STATUSES: Array<CommentStatus> = ["approved", "pending", "rejected"];

export function received(day: ReportDay): number {
  return day.approved + day.pending + day.rejected;
}

/** One column per day. The numbers are in a table as well, for readers who cannot see the columns. */
export function DayChart({ days }: { days: Array<ReportDay> }) {
  const t = useDict();
  const [active, setActive] = useState<number | null>(null);
  const top = axisTop(Math.max(...days.map(received)));

  // The day is a calendar day already, so it is read and written in UTC.
  const label = (day: ReportDay, weekday = false) =>
    new Date(day.day).toLocaleDateString(t.locale, {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      weekday: weekday ? "short" : undefined,
    });
  const breakdown = (day: ReportDay) =>
    STATUSES.flatMap((status) =>
      day[status] > 0 ? [t.report.breakdown(day[status], status)] : [],
    );

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      const from = active ?? days.length - 1 - step;
      setActive(Math.min(days.length - 1, Math.max(0, from + step)));
    }
  };

  const shown = active === null ? undefined : days[active];
  const at = active === null ? 0 : ((active + 0.5) / days.length) * 100;
  const marks = [days[0], days[Math.floor(days.length / 2)], days.at(-1)];

  return (
    <figure>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 text-muted-foreground text-xs">
        <div
          aria-hidden="true"
          className="flex h-56 flex-col justify-between text-end tabular-nums"
        >
          {[top, top / 2, 0].map((tick) => (
            <span className="h-0 -translate-y-2" key={tick}>
              {tick.toLocaleString(t.locale)}
            </span>
          ))}
        </div>
        <div
          aria-label={t.report.chart}
          className="relative h-56 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card"
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          onPointerLeave={() => setActive(null)}
          role="img"
          tabIndex={0}
        >
          <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
            <i className="border-t" />
            <i className="border-t" />
            <i className="border-t" />
          </div>
          <div className="absolute inset-0 flex">
            {days.map((day, index) => (
              <div
                className="flex h-full min-w-0 flex-1 items-end justify-center px-[0.5px] sm:px-px"
                key={day.day}
                onPointerEnter={() => setActive(index)}
              >
                <div
                  className={`w-full max-w-6 rounded-t-sm bg-chart transition-opacity ${active === null || active === index ? "" : "opacity-48"}`}
                  style={{
                    height: `${(received(day) / top) * 100}%`,
                    minHeight: received(day) > 0 ? 2 : 0,
                  }}
                />
              </div>
            ))}
          </div>
          {shown && (
            <div
              className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-lg/5"
              style={{ left: `${at}%`, transform: `translateX(-${at}%)` }}
            >
              <div className="font-medium text-sm">{t.report.comments(received(shown))}</div>
              <div className="text-muted-foreground">{label(shown, true)}</div>
              {breakdown(shown).map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          )}
        </div>
        <div aria-hidden="true" className="col-start-2 mt-2 flex justify-between">
          {marks.map((day) => day && <span key={day.day}>{label(day)}</span>)}
        </div>
      </div>
      {/* The wrapper is what gets hidden: a table ignores the width that hides it. */}
      <div className="sr-only">
        <table>
          <caption>{t.report.chart}</caption>
          <thead>
            <tr>
              <th scope="col">{t.report.day}</th>
              <th scope="col">{t.report.received}</th>
              {STATUSES.map((status) => (
                <th key={status} scope="col">
                  {t.status[status]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.day}>
                <th scope="row">{label(day, true)}</th>
                <td>{received(day)}</td>
                {STATUSES.map((status) => (
                  <td key={status}>{day[status]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
