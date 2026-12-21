import type { ApiLead, Lang } from '@wehdathub/shared';
import { waitDuration } from './dates';
import { t } from './i18n';

const LABELS: Record<NonNullable<ApiLead['lastCallOutcome']>, { ar: string; en: string }> = {
  answered: { ar: 'رد واتكلمنا', en: 'Answered' },
  no_answer: { ar: 'ما ردش', en: 'No answer' },
  busy: { ar: 'مشغول', en: 'Busy' },
  interested: { ar: 'مهتم', en: 'Interested' },
  not_interested: { ar: 'مش مهتم', en: 'Not interested' },
  wrong_number: { ar: 'رقم غلط', en: 'Wrong number' },
  call_later: { ar: 'كلّمني بعدين', en: 'Call later' },
};

/** "آخر مكالمة: ما ردش · منذ ٢ ساعة": null until the lead has a call outcome. */
export function lastCallLine(lead: Pick<ApiLead, 'lastCallOutcome' | 'lastContactAt' | 'lastAttemptAt'>, lang: Lang, now = Date.now()): string | null {
  if (!lead.lastCallOutcome) return null;
  const outcome = lead.lastCallOutcome === 'no_answer' ? t(lang, 'noAnswerMark') : lead.lastCallOutcome === 'answered' ? t(lang, 'lastCallAnswered') : LABELS[lead.lastCallOutcome]?.[lang] ?? (lang === 'ar' ? 'متسجلة' : 'logged');
  // An older server sends no lastAttemptAt at all: only then does "no answer" borrow the contact time.
  const attempt = lead.lastCallOutcome === 'busy' || (lead.lastCallOutcome === 'no_answer' && lead.lastAttemptAt !== undefined);
  const at = attempt ? lead.lastAttemptAt : lead.lastContactAt;
  const ts = at ? Date.parse(at) : NaN;
  const base = `${t(lang, 'lastCall')}: ${outcome}`;
  if (!Number.isFinite(ts)) return base;
  const ago = waitDuration(Math.max(1, Math.round((now - ts) / 60_000)), lang);
  return `${base} · ${lang === 'ar' ? `منذ ${ago}` : `${ago} ago`}`;
}
