import { describe, expect, it } from 'vitest';
import { envelopeTypeSchema } from './envelope.js';

describe('envelopeTypeSchema', () => {
  it('accepts the MVP envelope types', () => {
    for (const type of ['PEA', 'CTO', 'ASSURANCE_VIE']) {
      expect(envelopeTypeSchema.parse(type)).toBe(type);
    }
  });

  it('rejects unknown envelope types', () => {
    expect(envelopeTypeSchema.safeParse('LIVRET_A').success).toBe(false);
  });
});
