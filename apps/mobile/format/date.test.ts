import { formatCloseDate, formatOrderDateTime } from './date';
import { INVALID } from './number';

describe('formatCloseDate', () => {
  it.each([
    ['2026-12-23', 'Clôture du 23/12'],
    ['2026-01-02', 'Clôture du 02/01'],
    ['2028-02-29', 'Clôture du 29/02'],
  ])('%s → %s', (input, expected) => {
    expect(formatCloseDate(input)).toBe(expected);
  });

  it('never converts the day to another time zone', () => {
    const zone = process.env.TZ;
    process.env.TZ = 'Pacific/Honolulu';
    try {
      expect(formatCloseDate('2026-12-23')).toBe('Clôture du 23/12');
    } finally {
      process.env.TZ = zone;
    }
  });

  it.each(['', '2026-12-23T00:00:00Z', '23/12/2026', '2026-02-30', '2026-13-01', '2026-1-2'])(
    'refuses %j',
    (input) => {
      expect(formatCloseDate(input)).toBe(INVALID);
    },
  );
});

describe('formatOrderDateTime', () => {
  it.each([
    // Winter time: Paris is UTC+1.
    ['2026-12-07T08:12:00Z', '07/12/2026 à 09:12'],
    // Summer time: Paris is UTC+2.
    ['2026-07-15T07:12:00Z', '15/07/2026 à 09:12'],
    // Midnight in Paris, still the previous day in UTC.
    ['2026-12-31T23:00:00Z', '01/01/2027 à 00:00'],
    ['2026-06-30T22:30:00Z', '01/07/2026 à 00:30'],
    // An explicit offset gives the same instant.
    ['2026-12-07T09:12:00+01:00', '07/12/2026 à 09:12'],
    ['2026-12-07T08:12:00.123Z', '07/12/2026 à 09:12'],
  ])('%s → %s', (input, expected) => {
    expect(formatOrderDateTime(input)).toBe(expected);
  });

  it('follows the switch to summer time (last Sunday of March, 01:00 UTC)', () => {
    expect(formatOrderDateTime('2026-03-29T00:59:00Z')).toBe('29/03/2026 à 01:59');
    expect(formatOrderDateTime('2026-03-29T01:00:00Z')).toBe('29/03/2026 à 03:00');
  });

  it('follows the switch back to winter time (last Sunday of October, 01:00 UTC)', () => {
    expect(formatOrderDateTime('2026-10-25T00:59:00Z')).toBe('25/10/2026 à 02:59');
    expect(formatOrderDateTime('2026-10-25T01:00:00Z')).toBe('25/10/2026 à 02:00');
  });

  it.each(['', '2026-12-07', '2026-12-07T08:12:00', 'yesterday', '2026-13-07T08:12:00Z'])(
    'refuses %j (no offset means an ambiguous instant)',
    (input) => {
      expect(formatOrderDateTime(input)).toBe(INVALID);
    },
  );
});
