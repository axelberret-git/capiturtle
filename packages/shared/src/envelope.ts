import { z } from 'zod';

/**
 * Investment envelope types. Extensible: crypto, real estate, PER and PEE
 * will be added after the MVP.
 */
export const envelopeTypeSchema = z.enum(['PEA', 'CTO', 'ASSURANCE_VIE']);

export type EnvelopeType = z.infer<typeof envelopeTypeSchema>;
