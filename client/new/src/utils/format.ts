import { i18n } from '@lingui/core';

// Used when no locale is passed and lingui has not activated one yet (e.g. in tests).
const DEFAULT_LOCALE = 'en-US';

function resolveLocale(locale?: string): string {
  return locale ?? i18n.locale ?? DEFAULT_LOCALE;
}

// Caches one Intl.DateTimeFormat per locale, since construction is relatively expensive.
function cachedFormatter(options: Intl.DateTimeFormatOptions) {
  const cache = new Map<string, Intl.DateTimeFormat>();
  return (locale: string) => {
    let formatter = cache.get(locale);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(locale, options);
      cache.set(locale, formatter);
    }
    return formatter;
  };
}

const timeParts = cachedFormatter({ hour: 'numeric', minute: '2-digit', hour12: true });
const weekdayShort = cachedFormatter({ weekday: 'short' });
const monthShort = cachedFormatter({ month: 'short' });
const monthDayYearTime = cachedFormatter({
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** `h:mma` lower-cased with the trailing "m" dropped: `3:00p`, `11:30a` (Flutter `formatTimeShort`). */
export function formatTimeShort(date: Date, locale?: string): string {
  return timeParts(resolveLocale(locale))
    .format(date)
    .replace(/\s/g, '')
    .toLowerCase()
    .replace(/m$/, '');
}

export const formatMonthShortUpper = (d: Date, locale?: string) =>
  monthShort(resolveLocale(locale)).format(d).toUpperCase();
export const formatWeekdayShort = (d: Date, locale?: string) =>
  weekdayShort(resolveLocale(locale)).format(d);

const monthDayTime = cachedFormatter({
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/** Chat line stamp, no year: `Nov 4, 06:15 PM`. */
export function formatChatStamp(date: Date, locale?: string): string {
  return monthDayTime(resolveLocale(locale)).format(date);
}

/** Community announcement stamp: `Nov 4, 2026, 6:15 PM`. */
export function formatLongStamp(date: Date, locale?: string): string {
  return monthDayYearTime(resolveLocale(locale)).format(date);
}

/** Whole calendar days from `from` to `to` (local time); negative if `to` is earlier. */
export function calendarDayDiff(to: Date, from: Date): number {
  const a = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  const b = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((a - b) / 86_400_000);
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return calendarDayDiff(a, b) === 0;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function compactNumber(n: number, locale?: string): string {
  return new Intl.NumberFormat(resolveLocale(locale), { notation: 'compact' }).format(n);
}

export function timeZoneAbbreviation(date: Date, locale?: string): string {
  const part = new Intl.DateTimeFormat(resolveLocale(locale), { timeZoneName: 'short' })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName');
  return part?.value ?? '';
}

export function initials(name: string | undefined | null): string {
  const trimmed = (name ?? '').trim();
  return trimmed ? trimmed[0]!.toUpperCase() : '?';
}
