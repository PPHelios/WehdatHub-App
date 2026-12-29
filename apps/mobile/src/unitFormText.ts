import type { Lang } from '@wehdathub/shared';

// Strings of the add/edit unit form that are new with the one box and the four sections (docs/plans/unified-unit-box.md).
const TEXT = {
  ar: {
    step1: 'الوحدة والمكان', step2: 'المساحة والسعر', step3: 'التسليم والدفع', step4: 'المالك والصور',
    next: 'التالي', back: 'رجوع', jump: 'أقسام البيانات',
    boxLabel: 'المكان والمميزات *', boxPlaceholder: 'اكتب كمبوند أو منطقة أو ميزة',
    boxRequest: 'اطلب مكان جديد: «{s}»', boxOther: 'ضيف «{s}» كميزة تانية', boxNotInList: 'مش في القائمة', boxNew: 'جديد',
    boxSwap: 'اتغير المكان: {a} بقى {b}', boxPlaces: 'الأماكن', boxFeatures: 'المميزات', boxNoPlace: 'اختار مكان من القايمة',
    boxFromText: 'اتقرا من الرسالة. راجعه قبل الحفظ.', boxRemove: 'شيل {s}',
    newTitle: 'اطلب مكان جديد', newHint: 'بيتحفظ مع الوحدة ويتراجع من الإدارة. المنطقة مطلوبة.',
    newName: 'الاسم بالإنجليزي *', newAr: 'الاسم بالعربي (اختياري)', newMap: 'لينك جوجل ماب (اختياري)',
    newDistrict: 'المنطقة الفرعية', newCity: 'المدينة',
    newArea: 'المنطقة *', newAreaSearch: 'ابحث بالعربي أو الإنجليزي', newAreaPick: 'اختار منطقة من القايمة', newSub: 'منطقة فرعية (اختياري)', newSubOffline: 'اتصل بالإنترنت عشان تحمّل قائمة المناطق',
    newSave: 'اطلب المكان', newCancel: 'إلغاء',
    ownerPrivate: 'بيانات المالك والعمولة والملاحظات مش بتظهر للعميل.',
    description: 'وصف للعميل (تلقائي من بيانات الوحدة)', describeAgain: 'اكتب الوصف من بيانات الوحدة',
    descExtra: 'تفاصيل زيادة للعميل (اختياري)', descExtraPh: 'مثال: شامل الضرائب والعمولة، فيو مفتوح',
    deliveryChoice: 'التسليم', deliveryLater: 'تسليم لاحق', payChoice: 'الدفع', payCash: 'كاش', payInst: 'أقساط',
    paidCashShort: 'المدفوع (كاش)',
    landLabel: 'مساحة الأرض م²', gardenLabel: 'الجنينة م²', roofLabel: 'الروف م²',
    rentLabel: 'الإيجار الشهري *', priceLabel: 'السعر *',
    ownerLeadHint: 'كود الليد لو المالك ليد عندك (L-0042)', moreDetails: 'تفاصيل أكتر (عمولة، بروكر، عنوان، لوكيشن)',
    jumpBlocked: 'ناقص في الخطوة دي. راجعه قبل ما تكمّل.',
  },
  en: {
    step1: 'Unit and place', step2: 'Size and price', step3: 'Delivery and payment', step4: 'Owner and photos',
    next: 'Next', back: 'Back', jump: 'Form sections',
    boxLabel: 'Place and features *', boxPlaceholder: 'Type a compound, area or feature',
    boxRequest: 'Request a new place: “{s}”', boxOther: 'Add “{s}” as another feature', boxNotInList: 'not in the list', boxNew: 'new',
    boxSwap: 'Place changed: {a} is now {b}', boxPlaces: 'Places', boxFeatures: 'Features', boxNoPlace: 'Pick a place from the list',
    boxFromText: 'Read from the message. Check it before saving.', boxRemove: 'Remove {s}',
    newTitle: 'Request a new place', newHint: 'It is saved with the unit and reviewed by the agency. The area is required.',
    newName: 'Name in English *', newAr: 'Arabic name (optional)', newMap: 'Google Maps link (optional)',
    newDistrict: 'Sub-area', newCity: 'City',
    newArea: 'Area *', newAreaSearch: 'Search in Arabic or English', newAreaPick: 'Pick an area from the list', newSub: 'Sub-zone (optional)', newSubOffline: 'Connect to load the area list',
    newSave: 'Request the place', newCancel: 'Cancel',
    ownerPrivate: 'Owner, commission and notes are never shown to clients.',
    description: 'Description for clients (auto from unit details)', describeAgain: 'Write it from the unit details',
    descExtra: 'Extra details for clients (optional)', descExtraPh: 'e.g. incl. taxes & commission, open view',
    deliveryChoice: 'Delivery', deliveryLater: 'Later delivery', payChoice: 'Payment', payCash: 'Cash', payInst: 'Installments',
    paidCashShort: 'Paid (cash)',
    landLabel: 'Land m²', gardenLabel: 'Garden m²', roofLabel: 'Roof m²',
    rentLabel: 'Monthly rent *', priceLabel: 'Price *',
    ownerLeadHint: 'Lead code if the owner is your client (L-0042)', moreDetails: 'More details (commission, co-broker, address, location)',
    jumpBlocked: 'Missing in this step. Check it before going on.',
  },
};

export type FormText = typeof TEXT.ar;
/** A string with its {placeholders} filled in. */
export const fill = (s: string, values: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_m, k) => values[k] ?? '');
export const uf = (lang: Lang): FormText => (lang === 'en' ? TEXT.en : TEXT.ar);
