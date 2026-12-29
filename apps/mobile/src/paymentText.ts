import { arCount, type Lang, type PaymentError, type PaymentMissing, type PaymentOfferReason, type PaymentOfferStatus, type PaymentRow } from '@wehdathub/shared';

// Words of the payment calculator, payment offers and the budget search. Same wording as the website; Egyptian Arabic first.
const TEXT = {
  ar: {
    calculator: 'حاسبة السداد', offer: 'عرض سداد', offers: 'خطط السداد للعميل', budgetFit: 'حسب ميزانية الليد',
    plans: 'أنظمة السداد', customPlan: 'نظام تاني', option: 'اختيار {n}', addOption: 'قارن باختيار تاني', removeOption: 'شيل الاختيار ده',
    price: 'السعر', downPct: 'المقدم %', downAmount: 'أو المقدم بالمبلغ', years: 'سنين التقسيط', frequency: 'دورية القسط',
    advanced: 'تفاصيل أكتر', deliveryPct: 'دفعة الاستلام %', discount: 'الخصم %', fees: 'مصاريف إضافية', maintenance: 'وديعة الصيانة %',
    maintenanceDue: 'ميعاد الصيانة', dueDelivery: 'عند الاستلام', dueInstallments: 'مع الأقساط', dueContract: 'عند التعاقد',
    toOwner: 'المطلوب للمالك', transferFee: 'رسوم التنازل', clubFee: 'اشتراك النادي', remaining: 'الباقي للمطوّر', installmentValue: 'قيمة القسط',
    monthly: 'شهري', quarterly: 'ربع سنوي', semi_annual: 'نص سنوي', annual: 'سنوي',
    down: 'المقدم', cash: 'دفع كاش', installment: 'القسط', first12: 'أول 12 شهر', atLeast: 'على الأقل {v}', total: 'الإجمالي', netPrice: 'السعر بعد الخصم',
    atDelivery: 'دفعة الاستلام', milestones: 'دفعات مرحلية', maintenanceRow: 'الصيانة', feesTotal: 'المصاريف', monthlyEq: 'يعادل في الشهر',
    byYear: 'الدفع سنة بسنة', year: 'سنة {n}', schedule: 'كل المواعيد', atDeliveryUndated: 'عند الاستلام', noDate: 'الميعاد مش محدد',
    notCounted: 'مش محسوب: {s}', down_payment: 'المقدم', installments: 'الأقساط', m_maintenance: 'الصيانة', m_fees: 'المصاريف', delivery: 'دفعة الاستلام',
    err_price: 'اكتب السعر عشان نحسب.', err_over_100: 'المقدم والدفعات أكبر من السعر. قلل منهم.', err_balance_undated: 'ميعاد الاستلام مش معروف، فلازم سنين تقسيط للباقي.',
    err_years: 'راجع سنين التقسيط.', err_resale: 'أرقام السداد ناقصة في الوحدة. كمّل المدفوع والمتبقي من تعديل الوحدة عشان تقدر تبعت.', err_input: 'راجع الأرقام المكتوبة.',
    outside: 'النظام ده بره حدود المطور: {s}', r_down_payment: 'المقدم أقل من المسموح', r_years: 'سنين التقسيط أكتر من المسموح', r_discount: 'الخصم أكبر من المسموح', r_frequency: 'دورية القسط مش متاحة', r_price: 'السعر أقل من سعر الوحدة', r_maintenance: 'الصيانة أقل من المحدد', r_terms: 'اتشالت دفعات من النظام الأصلي',
    send: 'ابعت عرض سداد', currentPlan: 'خطة السداد الحالية', plan: 'خطة السداد', sendPlan: 'ابعت خطة السداد', commission: 'العمولة (اختياري)', commissionHint: 'اكتب 2.5% للنسبة، أو المبلغ من غير % (مثلاً 50000). بتظهر للعميل في الرسالة والملف.', err_commission: 'العمولة: نسبة زي 2.5% (لحد 20%)، أو مبلغ من 100.', paid: 'المدفوع', lastDate: 'آخر قسط', foundTitle: 'أرقام مكتوبة في وصف الوحدة', foundSave: 'احفظها في الوحدة', editUnit: 'عدّل أرقام الوحدة', sendApproval: 'ابعت للموافقة', offline: 'مفيش نت. الحساب شغال من آخر بيانات اتحمّلت.', offlineNoData: 'مفيش نت، والبيانات دي لسه ماتحمّلتش على الموبايل.', offlineSend: 'الإرسال محتاج نت.',
    pickUnit: 'الوحدة', anyUnit: 'سعر تاني', unitTypes: 'أنواع الوحدات', from: 'من',
    forWhom: 'العرض لمين؟', pickLead: 'اختار ليد', changeLead: 'غيّر الليد', clientName: 'اسم العميل (اختياري)', clientPhone: 'رقم العميل (اختياري)', messageLang: 'لغة العرض', create: 'اعمل العرض',
    pdfFailed: 'مقدرناش نجهّز ملف PDF. جرّب تاني.', created: 'العرض اتعمل.', waitingApproval: 'العرض مستني موافقة المدير.',
    st_needs_approval: 'مستني موافقة', st_ready: 'جاهز', st_declined: 'اترفض', st_revoked: 'اتسحب', sent: 'اتبعت',
    all: 'الكل', waiting: 'مستنية موافقة', waitingCount: 'عروض سداد مستنية الموافقة ({n})', noOffers: 'لسه مفيش عروض سداد.', allOffers: 'كل العروض', more: 'اعرض أكتر',
    priceAt: 'السعر بتاريخ {d}', priceChanged: 'السعر اتغير وبقى {v}. اعمل عرض جديد بالسعر الحالي.',
    by: 'من {n}', opens: 'مرات الفتح', pdfs: 'فتح PDF', showings: 'طلبات المعاينة', lastOpened: 'آخر فتح', notOpened: 'لسه ماتفتحش',
    whatsapp: 'ابعت واتساب', share: 'مشاركة', pdf: 'ملف PDF', approve: 'موافقة', decline: 'رفض', declineNote: 'سبب الرفض', declinedBecause: 'سبب الرفض: {s}', withdraw: 'سحب العرض', withdrawAsk: 'تسحب العرض؟ اللينك هيقف عند العميل.', cancel: 'إلغاء',
    fitDown: 'المقدم المتاح', fitInstallment: 'أقصى قسط', fitYears: 'سنين التقسيط (اختياري)', fitType: 'نوع الوحدة', anyType: 'أي نوع', fitAsk: 'اكتب المقدم والقسط عشان تظهر الوحدات المناسبة.', fits: 'في الميزانية', near: 'قريبة من الميزانية', noFit: 'مفيش وحدات في الميزانية دي.',
    overDown: 'المقدم أعلى بـ {v}', overMonthly: 'الشهري أعلى بـ {v}', pick: 'اختيار', picked: 'متعلّم عليها', compare: 'اعمل لينك المقارنة ({n})', max5: 'لحد 5 وحدات.',
  },
  en: {
    calculator: 'Payment calculator', offer: 'Payment offer', offers: 'Payment plans', budgetFit: "By client's budget",
    plans: 'Payment plans', customPlan: 'Custom', option: 'Option {n}', addOption: 'Compare another option', removeOption: 'Remove this option',
    price: 'Price', downPct: 'Down payment %', downAmount: 'Or down payment amount', years: 'Installment years', frequency: 'Installment frequency',
    advanced: 'More details', deliveryPct: 'Payment at delivery %', discount: 'Discount %', fees: 'Extra fees', maintenance: 'Maintenance deposit %',
    maintenanceDue: 'Maintenance due', dueDelivery: 'At delivery', dueInstallments: 'With installments', dueContract: 'At contract',
    toOwner: 'Paid to the owner', transferFee: 'Transfer fee', clubFee: 'Club fee', remaining: 'Left to the developer', installmentValue: 'Installment amount',
    monthly: 'Monthly', quarterly: 'Quarterly', semi_annual: 'Semi-annual', annual: 'Annual',
    down: 'Down payment', cash: 'Cash payment', installment: 'Installment', first12: 'First 12 months', atLeast: 'At least {v}', total: 'Full total', netPrice: 'Price after discount',
    atDelivery: 'Payment at delivery', milestones: 'Milestone payments', maintenanceRow: 'Maintenance', feesTotal: 'Fees', monthlyEq: 'Monthly equivalent',
    byYear: 'Cost by year', year: 'Year {n}', schedule: 'All dates', atDeliveryUndated: 'At delivery', noDate: 'Date not set',
    notCounted: 'Not counted: {s}', down_payment: 'down payment', installments: 'installments', m_maintenance: 'maintenance', m_fees: 'fees', delivery: 'payment at delivery',
    err_price: 'Enter the price to calculate.', err_over_100: 'The down payment and payments are more than the price. Lower them.', err_balance_undated: 'The delivery date is unknown, so the balance needs installment years.',
    err_years: 'Check the installment years.', err_resale: "The unit's payment numbers are incomplete. Add what is paid and what remains in the unit to send this.", err_input: 'Check the numbers you typed.',
    outside: "This plan is outside the developer's limits: {s}", r_down_payment: 'down payment below the minimum', r_years: 'more years than allowed', r_discount: 'discount above the maximum', r_frequency: 'installment frequency not offered', r_price: 'price below the unit price', r_maintenance: 'maintenance below the set percentage', r_terms: 'payments removed from the original plan',
    send: 'Send payment offer', currentPlan: 'Current payment plan', plan: 'Payment plan', sendPlan: 'Send payment plan', commission: 'Commission (optional)', commissionHint: 'Write 2.5% for a percentage, or the amount without % (like 50000). The client sees it in the message and the file.', err_commission: 'Commission: a percentage like 2.5% (up to 20%), or an amount from 100.', paid: 'Already paid', lastDate: 'Last installment', foundTitle: "Numbers written in the unit's description", foundSave: 'Save them on the unit', editUnit: "Edit the unit's numbers", sendApproval: 'Send for approval', offline: 'You are offline. Calculating from the last loaded data.', offlineNoData: 'You are offline and this has not been loaded on the phone yet.', offlineSend: 'Sending needs a connection.',
    pickUnit: 'Unit', anyUnit: 'Another price', unitTypes: 'Unit types', from: 'from',
    forWhom: 'Who is the offer for?', pickLead: 'Pick a lead', changeLead: 'Change lead', clientName: 'Client name (optional)', clientPhone: 'Client number (optional)', messageLang: 'Offer language', create: 'Create offer',
    pdfFailed: 'The PDF could not be made. Try again.', created: 'Offer created.', waitingApproval: "The offer is waiting for a manager's approval.",
    st_needs_approval: 'Waiting for approval', st_ready: 'Ready', st_declined: 'Declined', st_revoked: 'Withdrawn', sent: 'Sent',
    all: 'All', waiting: 'Waiting for approval', waitingCount: 'Payment offers waiting for approval ({n})', noOffers: 'No payment offers yet.', allOffers: 'All offers', more: 'Show more',
    priceAt: 'Price as of {d}', priceChanged: 'The price changed to {v}. Make a new offer with the current price.',
    by: 'By {n}', opens: 'Opens', pdfs: 'PDF opens', showings: 'Showing requests', lastOpened: 'Last opened', notOpened: 'Not opened yet',
    whatsapp: 'Send on WhatsApp', share: 'Share', pdf: 'PDF', approve: 'Approve', decline: 'Decline', declineNote: 'Reason for declining', declinedBecause: 'Declined: {s}', withdraw: 'Withdraw offer', withdrawAsk: "Withdraw this offer? The client's link stops working.", cancel: 'Cancel',
    fitDown: 'Down payment they have', fitInstallment: 'Highest installment', fitYears: 'Installment years (optional)', fitType: 'Unit type', anyType: 'Any type', fitAsk: 'Enter the down payment and installment to see what fits.', fits: 'Within budget', near: 'Close to budget', noFit: 'No units within this budget.',
    overDown: 'Down payment over by {v}', overMonthly: 'Monthly over by {v}', pick: 'Pick', picked: 'Picked', compare: 'Make comparison link ({n})', max5: 'Up to 5 units.',
  },
} as const;

export type PaymentTextKey = keyof typeof TEXT.en;
export const py = (lang: Lang) => TEXT[lang];
export const pf = (lang: Lang, key: PaymentTextKey, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce<string>((s, [k, v]) => s.replace(`{${k}}`, String(v)), TEXT[lang][key]);

const list = (lang: Lang) => (lang === 'ar' ? '، ' : ', ');
export const errorLine = (lang: Lang, e: PaymentError | 'input') => TEXT[lang][`err_${e}`];
export const reasonsText = (lang: Lang, reasons: readonly PaymentOfferReason[]) => reasons.map((r) => TEXT[lang][`r_${r}`] ?? r).join(list(lang));
export const statusText = (lang: Lang, s: PaymentOfferStatus) => TEXT[lang][`st_${s}`] ?? s;
export const missingText = (lang: Lang, missing: readonly PaymentMissing[]) =>
  missing.map((m) => TEXT[lang][m === 'maintenance' ? 'm_maintenance' : m === 'fees' ? 'm_fees' : m]).join(list(lang));

/** A studio has one room; an unknown or zero count is left out. */
export const roomsText = (lang: Lang, rooms: number | null | undefined) =>
  !rooms ? '' : lang === 'ar' ? arCount(rooms, 'غرفة واحدة', 'غرفتين', 'غرف', 'غرفة') : `${rooms} ${rooms === 1 ? 'room' : 'rooms'}`;

const ROW_NAMES: Record<PaymentRow['kind'], [string, string]> = {
  down: ['المقدم', 'Down payment'], cash: ['دفع كاش', 'Cash payment'], installment: ['قسط', 'Installment'], milestone: ['دفعة', 'Milestone payment'],
  delivery: ['دفعة الاستلام', 'Payment at delivery'], balance: ['باقي المبلغ', 'Balance'], maintenance: ['الصيانة', 'Maintenance'], fee: ['مصاريف', 'Fee'],
  owner: ['المدفوع للمالك', 'Paid to the owner'], transfer: ['رسوم التنازل', 'Transfer fee'], club: ['اشتراك النادي', 'Club fee'],
};

/** "Installment 3", "Down payment"; a milestone's or a fee's own name when it has one (server: domain/paymentRows.js). */
export function rowName(lang: Lang, row: PaymentRow): string {
  const own = String(row.label ?? '').trim();
  if (own && (row.kind === 'milestone' || row.kind === 'fee')) return own;
  const name = ROW_NAMES[row.kind]?.[lang === 'en' ? 1 : 0] ?? own;
  return row.kind === 'installment' && row.n ? `${name} ${row.n}` : name;
}
