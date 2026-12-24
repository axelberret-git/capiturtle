/**
 * The provider's daily quota does not follow our calendar day: it resets at a
 * configurable wall-clock time in a configurable time zone. A "quota day" is
 * labelled by the local date on which it started (YYYY-MM-DD).
 */
export interface QuotaDaySettings {
  /** HH:MM, local to `timeZone`. */
  resetTime: string;
  /** IANA time zone, e.g. America/New_York. */
  timeZone: string;
}

function wallClock(instant: Date, timeZone: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '00';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    minutes: Number(part('hour')) * 60 + Number(part('minute')),
  };
}

function previousDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function resetMinutes(resetTime: string): number {
  const [hours = '0', minutes = '0'] = resetTime.split(':');
  return Number(hours) * 60 + Number(minutes);
}

/** Label of the quota day that contains `now`. */
export function quotaDay(now: Date, settings: QuotaDaySettings): string {
  const local = wallClock(now, settings.timeZone);
  return local.minutes >= resetMinutes(settings.resetTime) ? local.date : previousDate(local.date);
}
