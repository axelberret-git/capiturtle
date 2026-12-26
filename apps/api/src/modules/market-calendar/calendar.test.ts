import { describe, expect, it } from 'vitest';
import {
  calendarFor,
  EURONEXT,
  isTradingDay,
  lastClosedSession,
  localDateTime,
} from './calendar.js';

describe('isTradingDay (Euronext)', () => {
  it('closes on weekends and on the published closures', () => {
    for (const date of [
      '2026-12-26', // Saturday
      '2026-12-27', // Sunday
      '2026-01-01',
      '2026-04-03', // Good Friday
      '2026-04-06', // Easter Monday
      '2026-05-01',
      '2026-12-25',
      '2027-01-01',
      '2027-03-26',
      '2027-03-29',
    ]) {
      expect(isTradingDay(date, EURONEXT).open, date).toBe(false);
    }
  });

  it('opens on half trading days and on other weekdays', () => {
    for (const date of ['2026-12-24', '2026-12-31', '2026-12-28', '2027-05-06', '2027-12-24']) {
      expect(isTradingDay(date, EURONEXT).open, date).toBe(true);
    }
  });

  it('reports a year without closure list, and still excludes weekends', () => {
    expect(isTradingDay('2028-01-03', EURONEXT)).toEqual({
      date: '2028-01-03',
      open: true,
      covered: false,
    });
    expect(isTradingDay('2028-01-01', EURONEXT).open).toBe(false);
  });
});

describe('lastClosedSession (Euronext)', () => {
  it('is today once the session closed, the previous trading day before', () => {
    // Monday 28 December 2026: 17:29 then 17:30 in Paris (UTC+1).
    // Before the close, the previous session is Thursday 24 (half day): Friday 25 is closed.
    expect(lastClosedSession(new Date('2026-12-28T16:29:00Z'), EURONEXT).date).toBe('2026-12-24');
    expect(lastClosedSession(new Date('2026-12-28T16:30:00Z'), EURONEXT).date).toBe('2026-12-28');
  });

  it('skips the weekend and the holidays', () => {
    // Saturday 26 December 2026: Friday 25 is Christmas, Thursday 24 a half day.
    expect(lastClosedSession(new Date('2026-12-26T10:00:00Z'), EURONEXT).date).toBe('2026-12-24');
    // Tuesday 7 April 2026, 9:00: Easter Monday and Good Friday are closed.
    expect(lastClosedSession(new Date('2026-04-07T07:00:00Z'), EURONEXT).date).toBe('2026-04-02');
  });

  it('uses Paris time across daylight saving changes', () => {
    // Sunday 28 March 2027: clocks go forward. Monday 29 is Easter Monday.
    // Tuesday 30 March 2027 at 22:00 in Paris is 20:00 UTC (UTC+2).
    expect(lastClosedSession(new Date('2027-03-30T20:00:00Z'), EURONEXT).date).toBe('2027-03-30');
    // Monday 26 October 2026 at 17:30 in Paris is 16:30 UTC (back to UTC+1).
    expect(lastClosedSession(new Date('2026-10-26T16:30:00Z'), EURONEXT).date).toBe('2026-10-26');
    expect(lastClosedSession(new Date('2026-10-26T16:29:00Z'), EURONEXT).date).toBe('2026-10-23');
  });

  it('turns midnight in Paris into the right local day', () => {
    // 23:30 UTC on 28 December is 00:30 on 29 December in Paris.
    expect(localDateTime(new Date('2026-12-28T23:30:00Z'), 'Europe/Paris')).toEqual({
      date: '2026-12-29',
      minutes: 30,
    });
  });
});

describe('calendarFor', () => {
  it('maps Paris and Amsterdam to Euronext, other places to nothing', () => {
    expect(calendarFor('XPAR')).toBe(EURONEXT);
    expect(calendarFor('XAMS')).toBe(EURONEXT);
    expect(calendarFor('XETR')).toBeNull();
  });
});
