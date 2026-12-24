/** A quarter of an hour. Every time zone in use is a multiple of it away from UTC. */
export const SLOT = 15 * 60 * 1000;

const DAY = 24 * 60 * 60 * 1000;

export interface ReportDays {
  /** Midnight at the start of the first day. */
  since: number;
  /** The calendar day of an instant, as YYYY-MM-DD. */
  dayOf: (instant: number) => string;
  /** Every day, oldest first. */
  list: Array<string>;
}

/**
 * The last days up to today, in a time zone. SQLite knows no time zones, so rows are counted per
 * slot in the database and the slots are put into days here. Throws a RangeError when the time
 * zone does not exist.
 */
export function reportDays(count: number, timeZone: string, now: number): ReportDays {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dayOf = (instant: number): string => {
    const parts = Object.fromEntries(
      format.formatToParts(instant).map((part) => [part.type, part.value]),
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  };

  const today = Date.parse(dayOf(now));
  const list = Array.from({ length: count }, (_, index) =>
    new Date(today - (count - 1 - index) * DAY).toISOString().slice(0, 10),
  );
  const first = list[0] ?? dayOf(now);
  // No time zone is more than 14 hours ahead of UTC, so the day begins somewhere after this.
  let since = Date.parse(first) - 14 * 60 * 60 * 1000;
  while (dayOf(since) < first) {
    since += SLOT;
  }
  return { since, dayOf, list };
}
