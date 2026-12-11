import { describe, expect, it } from 'vitest';
import { aiLimitsSchema, codeSchema, fxSchema, phoneSchema } from './validation';

describe('Arabic digits', () => {
  it('are accepted in the sign-in code and phone', () => {
    expect(codeSchema.parse('١٢٣٤٥٦')).toBe('123456');
    expect(phoneSchema.parse('٠١٠١٢٣٤٥٦٧٨')).toBe('01012345678');
  });
});

describe('settings forms', () => {
  it('reads Arabic digits and the Arabic decimal mark', () => {
    expect(fxSchema.safeParse({ USD: '٥٠٫٥', EUR: '', referenceCurrency: '', referenceRate: '' }).data?.USD).toBe('50.5');
    expect(aiLimitsSchema.safeParse({ mode: 'per_user', defaultCredits: '٣٠', overrides: {} }).data?.defaultCredits).toBe('30');
  });
  it('fxSchema takes plain rates and rejects text', () => {
    expect(fxSchema.safeParse({ USD: '50.5', EUR: '', referenceCurrency: 'gbp', referenceRate: '' }).data?.referenceCurrency).toBe('GBP');
    expect(fxSchema.safeParse({ USD: '5e1', EUR: '', referenceCurrency: '', referenceRate: '' }).success).toBe(false);
  });
  it('aiLimitsSchema takes whole numbers only', () => {
    expect(aiLimitsSchema.safeParse({ mode: 'per_user', defaultCredits: '30', overrides: { a: '' } }).success).toBe(true);
    expect(aiLimitsSchema.safeParse({ mode: 'per_user', defaultCredits: '3.5', overrides: {} }).success).toBe(false);
    expect(aiLimitsSchema.safeParse({ mode: 'x', defaultCredits: '', overrides: {} }).success).toBe(false);
  });
});
