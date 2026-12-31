import { normalizeDecimalInput } from './input';

describe('normalizeDecimalInput', () => {
  it('turns a typed dot into the French comma', () => {
    expect(normalizeDecimalInput('140.00')).toBe('140,00');
    expect(normalizeDecimalInput('140.')).toBe('140,');
    expect(normalizeDecimalInput('12.5')).toBe('12,5');
  });

  it('leaves a comma and plain digits as they are', () => {
    expect(normalizeDecimalInput('140,00')).toBe('140,00');
    expect(normalizeDecimalInput('140')).toBe('140');
    expect(normalizeDecimalInput('')).toBe('');
  });
});
