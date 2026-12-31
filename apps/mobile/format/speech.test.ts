import { formatAmountChange, formatPercentChange } from './number';
import { speakChange } from './speech';

describe('speakChange', () => {
  it('reads a rise in euros and percent as one sentence, without signs', () => {
    expect(speakChange(formatAmountChange('387.9'), formatPercentChange('8.4749'))).toBe(
      'en hausse de 387,90 euros, soit 8,5 %',
    );
  });

  it('reads a fall', () => {
    expect(speakChange(formatAmountChange('-24'), formatPercentChange('-6.4'))).toBe(
      'en baisse de 24,00 euros, soit 6,4 %',
    );
  });

  it('reads zero without direction', () => {
    expect(speakChange(formatAmountChange('-0.001'))).toBe('sans variation, 0,00 euro');
  });

  it('keeps the singular below 2 euros and the plural from 2', () => {
    expect(speakChange(formatAmountChange('1.5'))).toBe('en hausse de 1,50 euro');
    expect(speakChange(formatAmountChange('2'))).toBe('en hausse de 2,00 euros');
    expect(speakChange(formatAmountChange('-1234.5'))).toBe('en baisse de 1\u202F234,50 euros');
  });

  it('follows the euros, and reads the percentage alone when it rounds to zero', () => {
    expect(speakChange(formatAmountChange('0.5'), formatPercentChange('0.01'))).toBe(
      'en hausse de 0,50 euro, soit 0,0 %',
    );
  });

  it('gives the percentage its own words when it points the other way', () => {
    expect(speakChange(formatAmountChange('3'), formatPercentChange('-0.2'))).toBe(
      'en hausse de 3,00 euros, soit en baisse de 0,2 %',
    );
  });

  it('reads a percentage alone', () => {
    expect(speakChange(undefined, formatPercentChange('11.2'))).toBe('en hausse de 11,2 %');
  });

  it('never reads an invalid value as a number', () => {
    expect(speakChange(formatAmountChange('abc'))).toBe('Variation indisponible');
    expect(speakChange()).toBe('Variation indisponible');
  });
});
