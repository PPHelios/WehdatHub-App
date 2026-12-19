import type { Lang } from '@wehdathub/shared';
import { t } from '../i18n';

/** Display copy only. Keep the server's queue keys and counts intact. */
export function homeTileCopy(key: string, lang: Lang): { title?: string; hint?: string } {
  const ar = lang === 'ar';
  switch (key) {
    case 'approvals':
      return { title: t(lang, 'pc_approvals'), hint: ar ? 'بروكرز طالبين يشوفوا بيانات المالك' : 'Brokers are requesting access' };
    case 'owner-names':
      return { title: t(lang, 'pc_ownerNames'), hint: ar ? 'راجع التعديلات قبل الموافقة' : 'Review edits before approval' };
    case 'intake':
      return { title: t(lang, 'pc_intake'), hint: '' };
    case 'waiting':
    case 'waiting-over-1h':
      return { title: t(lang, 'pc_waiting'), hint: ar ? 'عدّى على إضافتها أكتر من ساعة من غير تواصل متسجّل' : 'Assigned leads added over an hour ago with no contact logged' };
    case 'late':
    case 'overdue_calls':
      return { title: t(lang, 'kpiLate'), hint: ar ? 'لسه محتاجة متابعة' : 'Still need follow-up' };
    case 'overdue_viewings':
      return { title: t(lang, 'sr_title'), hint: t(lang, 'shShowingOverdueHint') };
    case 'hot':
      return { title: ar ? 'ليدز فتحوا العروض كذا مرة' : 'Repeat offer views', hint: ar ? '3 مرات أو أكتر في 48 ساعة، ومفيش تواصل بعدها' : 'At least 3 opens in 48 hours with no contact logged since' };
    case 'quiet_brokers':
      return { title: ar ? 'بروكرز من غير تحديثات' : 'Brokers without updates', hint: ar ? 'مفيش تحديثات على الليدز آخر 48 ساعة' : 'No lead updates in 48 hours' };
    case 'after_viewing':
      return { title: ar ? 'متابعات متأخرة بعد المعاينة' : 'Overdue showing follow-ups', hint: ar ? 'ميعاد المتابعة فات' : 'The follow-up was due earlier' };
    case 'no_next_step':
      return { title: ar ? 'ليدز من غير متابعة' : 'Leads without follow-up', hint: ar ? 'مفيش ميعاد متابعة متحدد' : 'No follow-up scheduled' };
    case 'unassigned':
      return { title: t(lang, 'll_waitingBroker'), hint: ar ? 'لسه متوزعتش على بروكر' : 'No broker assigned yet' };
    case 'tomorrow-viewings':
      return { title: t(lang, 'pc_tomorrow'), hint: '' };
    default:
      return {};
  }
}
