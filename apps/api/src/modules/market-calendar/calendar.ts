/**
 * Trading sessions of the supported places (ADR 0008). Weekends are closed;
 * the other closures come from a list versioned per year, read from the
 * exchange's own trading calendar. Half trading days count as sessions.
 */

export interface MarketCalendar {
  name: string;
  timeZone: string;
  /** Local closing time, HH:MM. A session counts as closed from this time on. */
  closeTime: string;
  /** Full-day closures on weekdays, by year, as YYYY-MM-DD. */
  closures: Readonly<Record<number, readonly string[]>>;
}

/**
 * Euronext cash markets, Paris and Amsterdam share it. Source: the Paris
 * column of https://live.euronext.com/en/resources/trading-hours-holidays
 * (read on 2026-12-26). Add next year's list as soon as Euronext publishes it.
 */
export const EURONEXT: MarketCalendar = {
  name: 'Euronext',
  timeZone: 'Europe/Paris',
  closeTime: '17:30',
  closures: {
    // 26 December 2026 is a Saturday. Half days on 24 and 31 December.
    2026: ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-12-25'],
    // 1 May, 25 and 26 December 2027 fall on weekends. Half days on 24 and 31 December.
    2027: ['2027-01-01', '2027-03-26', '2027-03-29'],
  },
};

const CALENDARS_BY_MIC: Readonly<Record<string, MarketCalendar>> = {
  XPAR: EURONEXT,
  XAMS: EURONEXT,
};

/** The calendar of a place, or null when the place has none yet. */
export function calendarFor(mic: string): MarketCalendar | null {
  return CALENDARS_BY_MIC[mic] ?? null;
}

export interface SessionDay {
  /** YYYY-MM-DD. */
  date: string;
  /** False when the year has no closure list yet: weekends are still excluded. */
  covered: boolean;
}

/** Local date and minutes since midnight of `now` in a time zone. */
export function localDateTime(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    minutes: Number.parseInt(part('hour'), 10) * 60 + Number.parseInt(part('minute'), 10),
  };
}

// Calendar arithmetic on plain dates, at noon UTC: no time zone can shift the day.
function shiftDate(date: string, days: number): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function isWeekend(date: string): boolean {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

export function isTradingDay(
  date: string,
  calendar: MarketCalendar,
): SessionDay & { open: boolean } {
  const closures = calendar.closures[Number.parseInt(date.slice(0, 4), 10)];
  const open = !isWeekend(date) && !(closures ?? []).includes(date);
  return { date, open, covered: closures !== undefined };
}

function minutesOf(time: string): number {
  const [hours = '0', minutes = '0'] = time.split(':');
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes, 10);
}

/**
 * The last session already closed at `now`: today after the closing time of a
 * trading day, otherwise the previous trading day. Its close is the one the
 * provider should have published.
 */
export function lastClosedSession(now: Date, calendar: MarketCalendar): SessionDay {
  const local = localDateTime(now, calendar.timeZone);
  let date = local.date;
  if (local.minutes < minutesOf(calendar.closeTime)) date = shiftDate(date, -1);
  // Never more than a few days back: weekends and holidays are short.
  for (let i = 0; i < 15; i += 1) {
    const day = isTradingDay(date, calendar);
    if (day.open) return { date, covered: day.covered };
    date = shiftDate(date, -1);
  }
  throw new Error(`No trading session in the 15 days before ${local.date} (${calendar.name})`);
}
