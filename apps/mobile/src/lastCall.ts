import type { ApiLead, Lang } from '@wehdathub/shared';
import { waitDuration } from './dates';
import { t } from './i18n';

/** "آخر مكالمة: ما ردش · منذ ٢ ساعة": null until the lead has a call outcome and a contact time. */
export function lastCallLine(lead: Pick<ApiLead, 'lastCallOutcome' | 'lastContactAt'>, lang: Lang, now = Date.now()): string | null {
  if (!lead.lastCallOutcome) return null;
  const outcome = t(lang, lead.lastCallOutcome === 'no_answer' ? 'noAnswerMark' : 'lastCallAnswered');
  const ts = lead.lastContactAt ? Date.parse(lead.lastContactAt) : NaN;
  const base = `${t(lang, 'lastCall')}: ${outcome}`;
  if (!Number.isFinite(ts)) return base;
  const ago = waitDuration(Math.max(1, Math.round((now - ts) / 60_000)), lang);
  return `${base} · ${lang === 'ar' ? `منذ ${ago}` : `${ago} ago`}`;
}
