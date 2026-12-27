import { z } from 'zod';
import { normalizePhoneDigits } from './phone';

/** Arabic-Indic and Persian digits to 0-9, so a phone or code typed on an Arabic keyboard is accepted. */
export const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) >= 0x6f0 ? d.charCodeAt(0) - 0x6f0 : d.charCodeAt(0) - 0x660));

/** An Egyptian mobile as typed by a person (01012345678, +20 101 234 5678, 201012345678): 01 then 0, 1, 2 or 5, then 8 digits (11 digits with the leading 0). */
export const phoneSchema = z
  .string()
  .transform((v) => latinDigits(v).replace(/[\s\-()+]/g, ''))
  .pipe(z.string().regex(/^(?:20|0)?1[0125]\d{8}$/));

/** A client's or owner's number: Egyptian, or foreign with + / 00 and the country code. Sign-in keeps the Egyptian-only phoneSchema. */
export const contactPhoneSchema = z.string().refine((v) => normalizePhoneDigits(v) !== null);

/** The six-digit sign-in code. */
export const codeSchema = z.string().transform((v) => latinDigits(v).replace(/\s/g, '')).pipe(z.string().regex(/^\d{6}$/));

/** Self-serve trial signup input from the mobile app. */
export const signupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().max(120).refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)).transform((v) => v || undefined).optional(),
  agency: z.string().trim().max(120).optional(),
  tier: z.enum(['solo', 'team']).default('solo'),
  channel: z.enum(['telegram', 'whatsapp']).default('telegram'),
  lang: z.enum(['ar', 'en']).optional(),
  /** Optional referral (invite) code: 6 letters or digits, upper-cased; empty means none. */
  referral: z.string().trim().toUpperCase().regex(/^(?:[A-Z0-9]{6})?$/).transform((v) => v || undefined).optional(),
});

/** "1.2.3" → [1,2,3]; anything else → [0,0,0]. */
const parts = (v: string): number[] => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : [0, 0, 0]);
/** True when the installed app is older than the lowest version the server supports. */
export function isOutdated(installed: string, minimum: string): boolean {
  const a = parts(installed);
  const b = parts(minimum);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

// Typed by hand: Arabic-Indic digits and the Arabic decimal mark read as Latin ones.
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.');
const text = (re: RegExp) => z.string().trim().transform(latin).pipe(z.string().regex(re));
const rateText = text(/^(?:\d{1,12}(?:\.\d{1,12})?)?$/);
const creditsText = text(/^\d{0,7}$/);
/** The exchange-rate form (typed text; blank clears a rate). Same pattern the server checks. */
export const fxSchema = z.object({ USD: rateText, EUR: rateText, referenceCurrency: z.string().trim().toUpperCase().regex(/^(?:[A-Z]{3})?$/), referenceRate: rateText });
/** The AI-limits form (typed text; blank = no number). */
export const aiLimitsSchema = z.object({ mode: z.enum(['pool', 'per_user']), defaultCredits: creditsText, overrides: z.record(z.string(), creditsText) });
