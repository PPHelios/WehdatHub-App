import { Platform } from 'react-native';
import { isSoloAccount } from './soloAccount';
import { arCount, type Lang } from '@wehdathub/shared';

/** Plan and expiry ladder words. Egyptian Arabic first. `{n}` is replaced by planFmt. Never steer users to pay on a website. */
const P = {
  ar: {
    bannerGrace: 'باقتك خلصت وإنت في فترة سماح: فاضل {n} يوم وكل حاجة شغالة.',
    bannerReadonly: 'الحساب للقراءة بس: تشوف وتبحث، لكن مينفعش تضيف أو تعدّل أو تستخدم الذكاء الاصطناعي. فاضل {n} يوم قبل ما يتوقف.',
    bannerBlocked: 'الحساب متوقف لحد التجديد. بياناتك محفوظة.',
    askManager: 'اطلب من مديرك يجدّد الباقة.',
    titleReadonly: 'الحساب للقراءة بس',
    titleBlocked: 'الحساب متوقف',
    bodyReadonly: 'الإضافة والتعديل والذكاء الاصطناعي واللينكات الجديدة متوقفة لحد ما الباقة تتجدّد.',
    bodyBlocked: 'الحساب متوقف لحد التجديد. بياناتك محفوظة.',
    openPlan: 'افتح صفحة الباقة',
    soloManageHint: 'تقدر تدير اشتراكك أو تستعيده من هنا.',
    soloBlockedHint: 'فعّل اشتراكك الشهري أو استعد مشترياتك لفتح الحساب فورًا.',
    orgManaged: 'خطة الشركة تُدار على مستوى المؤسسة. تواصل مع مسؤول حسابك أو فريق الدعم للمساعدة.',
    orgBlocked: 'الحساب متوقف حاليًا. تواصل مع مسؤول حسابك أو فريق الدعم.',
    noActivePlan: 'لا توجد باقة نشطة حاليًا.',
    soloSubTitle: 'وحدات هب سولو — شهري',
    soloSubSpecs: 'مستخدم واحد · 1,000 وحدة · 400 رصيد ذكاء اصطناعي شهريًا',
    soloSubPriceLoading: 'جاري تحميل السعر...',
    soloSubUnavailable: 'الاشتراك داخل التطبيق غير متاح حاليًا.',
    soloSubReload: 'إعادة تحميل العرض',
    soloSubSubscribe: 'اشترك الآن',
    soloSubRestore: 'استعادة المشتريات',
    soloSubManage: 'إدارة الاشتراك',
    soloSubRetryActivation: 'إعادة التفعيل',
    soloSubActivated: 'تم تفعيل اشتراكك بنجاح!',
    soloSubPendingApproval: 'عملية الدفع قيد المراجعة من المتجر. هيتفعّل حسابك تلقائيًا بمجرد التأكيد.',
    soloSubSyncPending: 'تم تأكيد الدفع بنجاح! جاري تفعيل الحساب — اضغط «إعادة التفعيل» لو متحدثش خلال لحظات.',
    soloSubSyncPendingCard: 'تم تأكيد الدفع بنجاح! اضغط «إعادة التفعيل» لو حسابك متفتحش خلال لحظات.',
    soloSubNothingRestore: 'مفيش مشتريات نشطة مرتبطة بحساب المتجر ده.',
    soloSubIdentityErr: 'تعذّر التحقق من الحساب. حاول تاني بعد لحظات.',
    soloSubBillingIssue: 'معرفناش نجدد اشتراكك. حدّث طريقة الدفع في {n} عشان الخدمة متقفش.',
    soloSubActiveLine: 'اشتراكك نشط عبر {n}',
    soloSubRenewsOn: 'يتجدد يوم {n}',
    soloSubWebActive: 'باقتك سولو نشطة',
    soloSubUntil: 'حتى {n}',
    soloSubPaused: 'اشتراكك في {n} موقوف مؤقتًا',
    soloSubAccessUntil: 'متاح حتى {n}',
    soloSubCancelled: 'تم إلغاء التجديد التلقائي · متاح حتى {n}.',
    soloSubPerMonth: '{n} / شهر',
    soloSubDisclosure: 'اشتراك شهري يتجدد تلقائيًا بسعر {n} شهريًا، ويُخصم من حساب المتجر عند تأكيد الشراء ما لم يتم إلغاؤه قبل 24 ساعة على الأقل من نهاية الفترة الحالية من إعدادات حساب المتجر.',
    soloSubTerms: 'شروط الخدمة',
    soloSubPrivacy: 'سياسة الخصوصية',
    ok: 'تمام',
    unitsWarn: 'وصلت {n}% من حد الوحدات. بتتحسب المتاحة والأرشيف واللي اتباعت.',
    unlimited: 'غير محدود',
    srcGrace: 'فترة سماح',
    srcReadonly: 'للقراءة بس',
    srcBlocked: 'متوقفة',
    srcTrial: 'فترة تجربة',
    errSame: 'دي باقتك الحالية بنفس المدة.',
    errDowngrade: 'مينفعش تنزّل الباقة وهي لسه مدفوعة. تقدر ترقّيها بس.',
    errPeriod: 'مينفعش تغيّر المدة وباقتك لسه مدفوعة.',
    errPending: 'فيه طلب ترقية مستني التأكيد.',
    errLapsed: 'الباقة خلصت. اختار باقة ومدة جديدة بدل الترقية.',
    errNotPaid: 'الترقية للباقات المدفوعة بس.',
    errPlan: 'الباقة أو المدة دي مش متاحة.',
    teamSeats: 'وصلت للحد الأقصى من المستخدمين في باقتك.',
  },
  en: {
    bannerGrace: 'Your plan ended and you are in a grace period: {n} days left and everything still works.',
    bannerReadonly: 'The account is read-only: you can view and search, but not add, edit or use AI. {n} days left before it stops.',
    bannerBlocked: 'The account is stopped until it is renewed. Your data is safe.',
    askManager: 'Ask your manager to renew the plan.',
    titleReadonly: 'The account is read-only',
    titleBlocked: 'The account is stopped',
    bodyReadonly: 'Adding, editing, AI and new links are off until the plan is renewed.',
    bodyBlocked: 'The account is stopped until it is renewed. Your data is safe.',
    openPlan: 'Open the Plan page',
    soloManageHint: 'Manage or restore your subscription below.',
    soloBlockedHint: 'Activate your monthly subscription or restore purchases to reopen your account.',
    orgManaged: "Your organization's plan is managed at the organization level. Contact your account administrator or support for assistance.",
    orgBlocked: 'Access is currently paused. Contact your account administrator or support.',
    noActivePlan: 'Your account does not have an active plan.',
    soloSubTitle: 'Wehdat Hub Solo — Monthly',
    soloSubSpecs: '1 user · 1,000 units · 400 AI credits / month',
    soloSubPriceLoading: 'Loading price...',
    soloSubUnavailable: 'In-app subscriptions are unavailable right now.',
    soloSubReload: 'Retry loading price',
    soloSubSubscribe: 'Subscribe',
    soloSubRestore: 'Restore Purchases',
    soloSubManage: 'Manage subscription',
    soloSubRetryActivation: 'Retry Activation',
    soloSubActivated: 'Your subscription is active!',
    soloSubPendingApproval: 'Payment is pending store approval. Your access will activate automatically once confirmed.',
    soloSubSyncPending: "Payment confirmed! Activating your account — tap Retry Activation if it doesn't unlock shortly.",
    soloSubSyncPendingCard: "Payment confirmed! Tap Retry Activation if your account doesn't unlock shortly.",
    soloSubNothingRestore: 'No active purchases found for this store account.',
    soloSubIdentityErr: 'Could not verify your account. Please try again.',
    soloSubBillingIssue: "We couldn't process your renewal — update your payment method in {n} to avoid interruption.",
    soloSubActiveLine: 'Active via {n}',
    soloSubRenewsOn: 'Renews on {n}',
    soloSubWebActive: 'Your Solo plan is active',
    soloSubUntil: 'until {n}',
    soloSubPaused: 'Your {n} subscription is paused',
    soloSubAccessUntil: 'access until {n}',
    soloSubCancelled: 'Auto-renew is off · access until {n}.',
    soloSubPerMonth: '{n} / month',
    soloSubDisclosure: 'Auto-renewable monthly subscription at {n}/month. Charged to your store account at confirmation and renews automatically unless cancelled at least 24 hours before the end of the current period in your store account settings.',
    soloSubTerms: 'Terms of Service',
    soloSubPrivacy: 'Privacy Policy',
    ok: 'OK',
    unitsWarn: 'You reached {n}% of your unit limit. Available, archived and sold units all count.',
    unlimited: 'Unlimited',
    srcGrace: 'Grace period',
    srcReadonly: 'Read-only',
    srcBlocked: 'Stopped',
    srcTrial: 'Trial',
    errSame: 'This is already your plan for the same length.',
    errDowngrade: 'You cannot downgrade while the plan is paid. You can only upgrade.',
    errPeriod: 'You cannot change the length while the plan is paid.',
    errPending: 'An upgrade request is already waiting for confirmation.',
    errLapsed: 'The plan has ended. Choose a new plan and length instead of an upgrade.',
    errNotPaid: 'Upgrades are for paid plans only.',
    errPlan: 'This plan or length is not available.',
    teamSeats: 'Your plan has reached its user limit.',
  },
} as const;

export type PlanTextKey = keyof (typeof P)['ar'];

/** Formats days remaining according to Arabic plural rules and English rules. */
export function formatDaysArabic(n: number): string {
  if (n <= 0) return 'النهارده آخر يوم';
  return `فاضل ${arCount(n, 'يوم', 'يومين', 'أيام', 'يوم', (x) => x.toLocaleString('en-US'))}`;
}

export function formatDaysLeft(lang: Lang, n: number): string {
  if (lang === 'ar') return formatDaysArabic(n);
  if (n <= 0) return 'today is the last day';
  if (n === 1) return '1 day left';
  return `${n} days left`;
}

export function preEndText(lang: Lang, source: 'paid' | 'trial', daysLeft: number): string {
  if (lang === 'ar') {
    if (source === 'trial') {
      if (daysLeft <= 0) return 'النهارده آخر يوم في فترة التجربة.';
      return `${formatDaysArabic(daysLeft)} على انتهاء فترة التجربة.`;
    }
    if (daysLeft <= 0) return 'النهارده آخر يوم في باقتك.';
    return `${formatDaysArabic(daysLeft)} على انتهاء باقتك.`;
  }
  if (source === 'trial') {
    if (daysLeft <= 0) return 'Today is the last day of your trial.';
    return `${formatDaysLeft('en', daysLeft)} on your trial.`;
  }
  if (daysLeft <= 0) return 'Today is the last day of your plan.';
  return `${formatDaysLeft('en', daysLeft)} on your plan.`;
}

export function unitCapText(lang: Lang, pct: number): string {
  if (lang === 'ar') {
    if (pct >= 100) return 'وصلت للحد الأقصى للوحدات (100%). مينفعش تضيف وحدات جديدة لحد ما الحد يزيد.';
    return `استهلكت ${pct}% من حد الوحدات. قربت توصل للحد الأقصى.`;
  }
  if (pct >= 100) return 'You reached 100% of your unit limit. You cannot add new units until the limit is raised.';
  return `You reached ${pct}% of your unit limit.`;
}

// Apple does not allow sending people to another way to pay, so the iPhone says this instead of naming the website.
const IOS_MANAGED = { ar: 'تغيير الباقة مش متاح من التطبيق.', en: 'Plan changes are not available in the app.' };

/** A plan string; `{n}` is replaced by `n` when given. */
export const planT = (lang: Lang, key: PlanTextKey, n?: number | string): string => {
  if (key === 'managedOnWeb' && Platform.OS === 'ios') return IOS_MANAGED[lang];
  if (typeof n === 'number') {
    if (key === 'bannerGrace') {
      if (lang === 'ar') {
        const d = n <= 0 ? 'النهارده آخر يوم' : formatDaysArabic(n);
        return `باقتك خلصت وإنت في فترة سماح: ${d} وكل حاجة شغالة.`;
      }
      const d = n <= 0 ? 'today is the last day' : n === 1 ? '1 day left' : `${n} days left`;
      return `Your plan ended and you are in a grace period: ${d} and everything still works.`;
    }
    if (key === 'bannerReadonly') {
      if (lang === 'ar') {
        const d = n <= 0 ? 'النهارده آخر يوم' : formatDaysArabic(n);
        return `الحساب للقراءة بس: تشوف وتبحث، لكن مينفعش تضيف أو تعدّل أو تستخدم الذكاء الاصطناعي. ${d} قبل ما يتوقف.`;
      }
      const d = n <= 0 ? 'Today is the last day' : n === 1 ? '1 day left' : `${n} days left`;
      return `The account is read-only: you can view and search, but not add, edit or use AI. ${d} before it stops.`;
    }
  }
  const s: string = key === 'askManager' && isSoloAccount() ? (lang === 'ar' ? 'جدّد الباقة.' : 'Renew the plan.') : P[lang][key];
  return n === undefined ? s : s.replace('{n}', typeof n === 'number' ? n.toLocaleString('en-US') : n);
};
