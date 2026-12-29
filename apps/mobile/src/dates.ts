import { AR_LOCALE, arCount } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';

const formats: Partial<Record<Lang, Intl.DateTimeFormat>> = {};
const durationNumbers: Partial<Record<Lang, Intl.NumberFormat>> = {};

/** A date and time for a list row ("12 Nov 2026, 10:30"). The formatter is built once per language: building one per row is slow. */
export function rowDate(lang: Lang, value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return 'Invalid Date';
  const f = (formats[lang] ??= new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }));
  return f.format(d);
}

const days: Partial<Record<Lang, Intl.DateTimeFormat>> = {};

/** The one way a day is written in the app ("23 Dec 2026" / «23 ديسمبر 2026»), from a time or a plain YYYY-MM-DD, on Cairo's calendar. */
export function dayText(lang: Lang, value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const f = (days[lang] ??= new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { day: 'numeric', month: lang === 'ar' ? 'long' : 'short', year: 'numeric', timeZone: 'Africa/Cairo' }));
  return f.format(d);
}

/** A wait in plain words: "1 day 1 hour" / «يوم وساعة», «3 أيام و5 ساعات», «12 دقيقة». */
export function waitDuration(minutes: number, lang: Lang): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const num = (durationNumbers[lang] ??= new Intl.NumberFormat(lang === 'ar' ? AR_LOCALE : 'en-GB'));
  // Egyptian counting (one shared rule): 1 يوم, 2 يومين, 3-10 أيام, 11+ يوم.
  const ar = (n: number, one: string, two: string, few: string) => arCount(n, one, two, few, one, (x) => num.format(x));
  const en = (n: number, word: string) => `${num.format(n)} ${word}${n === 1 ? '' : 's'}`;
  const day = lang === 'ar' ? ar(days, 'يوم', 'يومين', 'أيام') : en(days, 'day');
  const hour = lang === 'ar' ? ar(hours, 'ساعة', 'ساعتين', 'ساعات') : en(hours, 'hour');
  if (days) return hours ? (lang === 'ar' ? `${day} و${hour}` : `${day} ${hour}`) : day;
  if (hours) return hour;
  return lang === 'ar' ? `${num.format(minutes)} ${minutes >= 3 && minutes <= 10 ? 'دقايق' : 'دقيقة'}` : `${num.format(minutes)} min`;
}
