const STEPS: Array<[unit: Intl.RelativeTimeFormatUnit, ms: number]> = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** "3 hours ago" for the last week, a date for what is older. */
export function ago(instant: number, locale: string, now = Date.now()): string {
  const passed = now - instant;
  if (passed >= 7 * 86_400_000) {
    const sameYear = new Date(instant).getFullYear() === new Date(now).getFullYear();
    return new Date(instant).toLocaleDateString(locale, {
      year: sameYear ? undefined : "numeric",
      month: "short",
      day: "numeric",
    });
  }
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, ms] of STEPS) {
    if (passed >= ms) {
      return format.format(-Math.floor(passed / ms), unit);
    }
  }
  return format.format(0, "second");
}
