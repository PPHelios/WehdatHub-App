import { describe, expect, it } from 'vitest';
import { codeSchema, phoneSchema } from './validation';

describe('Arabic digits', () => {
  it('are accepted in the sign-in code and phone', () => {
    expect(codeSchema.parse('١٢٣٤٥٦')).toBe('123456');
    expect(phoneSchema.parse('٠١٠١٢٣٤٥٦٧٨')).toBe('01012345678');
  });
});
