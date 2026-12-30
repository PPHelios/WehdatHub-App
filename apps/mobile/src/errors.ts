import { ApiClientError, PlanLockedError, isPlanPayError } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { t } from './i18n';
import { planT } from './planText';
import type { PlanTextKey } from './planText';

const PLAN_ERR: Record<string, PlanTextKey> = { same_plan: 'errSame', downgrade: 'errDowngrade', not_allowed: 'errDowngrade', period_switch: 'errPeriod', upgrade_required: 'errPeriod', upgrade_pending: 'errPending', upgrade_stale: 'errPending', lapsed: 'errLapsed', not_paid: 'errNotPaid', plan: 'errPlan', forbidden: 'errPlan', amount: 'errPlan', too_many: 'errPending' };

/** Why a saved request's alerts are off (the server's `alertsBlocked`). */
export function missingAlertText(missing: string[], lang: 'ar' | 'en') {
  if (missing.includes('location')) return lang === 'ar' ? '🔕 اختار الكمبوند أو المنطقة الفرعية عشان نفعّل التنبيهات.' : '🔕 Choose a compound or subarea to turn on alerts.';
  if (missing.includes('budget')) return lang === 'ar' ? '🔕 حدّد أقصى ميزانية عشان نبلغك بالوحدات المناسبة.' : '🔕 Set a maximum budget to get notified of matching units.';
  if (missing.includes('property_type')) return lang === 'ar' ? '🔕 اختار نوع الوحدة عشان نفعّل التنبيهات.' : '🔕 Pick at least one unit type to turn on alerts.';
  if (missing.includes('listing_type')) return lang === 'ar' ? '🔕 حدّد بيع أو إيجار عشان نفعّل التنبيهات.' : '🔕 Choose buy or rent to turn on alerts.';
  return lang === 'ar' ? '🔕 التنبيهات واقفة لحد ما تكمل المطلوب.' : '🔕 Alerts off until required details are set.';
}

/** A plain-language message for any failed call (never a raw code). */
/** `kind` says what the call was for: the voice and unit lines only fit those calls. */
export function errorText(err: unknown, lang: Lang, kind?: 'voice' | 'unit' | 'server'): string {
  // The plan guard (402) opens its own sheet; the text here is only for screens that still show a line.
  if (err instanceof PlanLockedError) return planT(lang, err.phase === 'blocked' ? 'bodyBlocked' : 'bodyReadonly');
  if (err instanceof ApiClientError) {
    if (err.status === 422 && isPlanPayError(err.code)) return planT(lang, PLAN_ERR[err.code] ?? 'errPlan');
    if (err.status === 0) return t(lang, 'offline');
    if (err.status === 429) return t(lang, err.code === 'daily_cap' ? 'dailyCap' : 'tooMany');
    if (err.code === 'invalid_code') return t(lang, 'wrongCode');
    if (err.code === 'too_many_requests_broker') return t(lang, 'limitAlerts');
    if (err.code === 'cold_call_already_converted') {
      return lang === 'ar'
        ? 'الرقم ده اتحوّل قبل كده ومينفعش يتعدل.'
        : 'This row was already converted and cannot be modified.';
    }
    if (err.code === 'cold_call_file_empty') {
      return lang === 'ar'
        ? 'الملف فاضي ومفيهوش بيانات.'
        : 'The file is empty and has no rows.';
    }
    if (err.code === 'cold_call_no_phone_column') {
      return lang === 'ar'
        ? 'ملقيناش عمود لأرقام الموبايل في الملف. اتأكد إن فيه عمود أرقام.'
        : 'No phone number column was found in the file. Make sure it includes a phone column.';
    }
    if (err.code === 'cold_call_file_unreadable') {
      return lang === 'ar'
        ? 'الملف مش مقري. اتأكد إنه ملف Excel أو CSV سليم.'
        : 'The file could not be read. Make sure it is a valid Excel or CSV file.';
    }
    if (err.code === 'previous_broker_suspended') {
      return lang === 'ar'
        ? 'الوسيط السابق موقوف. الليد هيفضل مع الوسيط الحالي.'
        : 'The previous broker is suspended. The lead stays with its current broker.';
    }
    // A plan smaller than the active team, with how many people have to go first.
    if (err.code === 'seats_over' && typeof err.extra?.remove === 'number') {
      const { used, limit, remove } = err.extra;
      return lang === 'ar'
        ? `الباقة أصغر من الفريق. المستخدمين الشغالين: ${used}، والباقة بتاخد: ${limit}. مالك الشركة لازم يوقف ${remove} من صفحة الفريق الأول.`
        : `This plan is smaller than the team. Active users: ${used}, seats in the plan: ${limit}. The agency owner has to remove ${remove} on the Team page first.`;
    }
    // The server's own sentence for the failure (it adds `message` to every error answer), before the generic lines below.
    const said = err.extra?.message;
    if (typeof said === 'string' && said.trim() && said.length <= 240) return said.trim();
    if (err.code === 'voice_too_long') return t(lang, 'voiceTooLong');
    if (kind === 'voice' && err.status === 422) return t(lang, 'notHeard');
    if (kind === 'voice' && (err.status === 402 || err.status === 503)) return t(lang, 'voiceOff');
    if (kind === 'server' && err.status === 403) return t(lang, 'mrManagersNotAllowed');
    if (kind === 'server' && err.status === 422) return t(lang, 'fxBad'); // a number the server refuses (too big, not allowed)
    if (err.status === 404 && kind === 'server') return t(lang, 'updateServer'); // an older server has no such route
    if (err.status === 404) return t(lang, kind === 'unit' ? 'unitMissing' : 'notFound');
    // A refusal we have no words for is about this action, not a fault on our side.
    if (err.status >= 400 && err.status < 500) return t(lang, 'refused');
  }
  return t(lang, 'serverError');
}
