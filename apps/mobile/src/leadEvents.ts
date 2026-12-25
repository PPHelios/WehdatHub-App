import type { LeadEvent, Lang } from '@wehdathub/shared';
import { stageLabel } from './i18n';

const WORDS: Record<string, [string, string]> = {
  created: ['اتسجل الليد', 'Added the lead'],
  inquiry: ['الليد سأل تاني', 'The client asked again'],
  merged: ['اتضاف رقم لليد', 'Added a phone number'],
  assigned: ['سلّم الليد لبروكر', 'Assigned the lead'],
  assignment: ['سلّم الليد لبروكر', 'Assigned the lead'],
  contacted: ['كلّم الليد', 'Contacted the client'],
  follow_up_set: ['حدد متابعة', 'Set a follow-up'],
  follow_up: ['متابعة', 'Follow-up'],
  follow_up_done: ['خلّص المتابعة', 'Finished the follow-up'],
  follow_up_cancelled: ['لغى مكالمة المتابعة', 'Cancelled the follow-up call'],
  match_sent: ['بعت وحدات مناسبة لليد', 'Sent matching units'],
  viewing: ['حدد معاينة', 'Set a viewing'],
  request_set: ['سجل طلب الليد', 'Saved the client request'],
  offer: ['سجل عرض سعر', 'Recorded an offer'],
  flag: ['علّم الليد', 'Flagged the lead'],
  flag_handled: ['عالج التنبيه', 'Handled the flag'],
  edited: ['عدّل بيانات الليد', 'Edited the lead'],
  undo: ['تراجع عن خطوة', 'Undid a step'],
  unit_moved_out: ['وحدة اتشالت من اللينك', 'A unit left the link'],
};

/** A history line in plain words (never a raw code); notes show what was written. */
export function eventText(e: LeadEvent, lang: Lang): string {
  if (e.explanation) return e.explanation;
  if (e.kind === 'stage' && e.stage) return `${lang === 'ar' ? 'غيّر المرحلة إلى' : 'Moved the stage to'} ${stageLabel(lang, e.stage)}`;
  if (e.kind === 'note' && e.text) return e.text;
  const w = WORDS[e.kind];
  if (w) return e.text ? `${w[lang === 'ar' ? 0 : 1]}: ${e.text}` : w[lang === 'ar' ? 0 : 1];
  return e.text || (lang === 'ar' ? 'تحديث' : 'Update');
}
