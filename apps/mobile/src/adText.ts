import type { AdContact, AdLang, AdPlatform, AdPrice, Lang } from '@wehdathub/shared';

// Ad Studio words, the same as the web page (server web/routes/ads.js, domain/adWarnings.js) so a broker sees the same words on both.
type Pair = [ar: string, en: string];
const pick = (p: Pair, lang: Lang) => (lang === 'en' ? p[1] : p[0]);

export const AD_PLATFORMS: AdPlatform[] = ['facebook', 'instagram', 'whatsapp', 'dubizzle', 'portal'];
export const AD_LANGS: AdLang[] = ['ar', 'en', 'both'];
export const AD_PRICES: AdPrice[] = ['show', 'request', 'down'];
export const AD_CONTACTS: AdContact[] = ['me', 'whatsapp', 'agency', 'none'];

const PLATFORM: Record<AdPlatform, Pair> = { facebook: ['فيسبوك', 'Facebook'], instagram: ['إنستجرام', 'Instagram'], whatsapp: ['حالة واتساب', 'WhatsApp status'], dubizzle: ['دوبيزل', 'Dubizzle'], portal: ['بوابات العقارات', 'Property portals'] };
const LANGS: Record<AdLang, Pair> = { ar: ['عربي', 'Arabic'], en: ['إنجليزي', 'English'], both: ['الاتنين', 'Both'] };
const PRICE: Record<AdPrice, Pair> = { show: ['اظهر السعر', 'Show price'], request: ['السعر عند التواصل', 'On request'], down: ['المقدم بس', 'Down payment only'] };
const CONTACT: Record<AdContact, Pair> = { me: ['رقمي', 'My number'], whatsapp: ['لينك واتساب بتاعي', 'My WhatsApp link'], agency: ['رقم الشركة', 'Agency number'], none: ['من غير رقم', 'No number'] };
const WARN_LABEL: Record<string, Pair> = { phone: ['رقم تليفون', 'Phone number'], price: ['سعر', 'Price'], payment: ['نظام سداد', 'Payment terms'], date: ['ميعاد تسليم', 'Delivery date'], status: ['حالة الاستلام', 'Delivery status'], contact: ['إيميل أو لينك', 'Email or link'], private: ['بيانات خاصة بالوحدة', 'Private unit detail'] };
const WARN_HINT: Record<string, Pair> = {
  phone: ['الأرقام بتتغير. رقم التواصل بيتحط لوحده في الإعلان.', 'Numbers change. The contact number is added to each ad for you.'],
  price: ['الأسعار بتتغير. سعر الوحدة بيتحط لوحده.', "Prices change. The unit's price is added for you."],
  payment: ['أنظمة السداد بتتغير. نظام الوحدة بيتحط لوحده.', "Payment plans change. The unit's plan is added for you."],
  date: ['مواعيد التسليم بتتغير. موعد الوحدة بيتحط لوحده.', "Delivery dates change. The unit's date is added for you."],
  status: ['دي حالة الوحدة مش الكمبوند.', 'That describes the unit, not the compound.'],
  contact: ['العميل ممكن يروح لحد تاني.', 'Clients may go elsewhere.'],
  private: ['اتأكد إنك عايز تنشر ده.', 'Make sure you want to publish this.'],
};

export const adPlatformName = (k: AdPlatform, lang: Lang) => pick(PLATFORM[k], lang);
export const adLangName = (k: AdLang, lang: Lang) => pick(LANGS[k], lang);
export const adPriceName = (k: AdPrice, lang: Lang) => pick(PRICE[k], lang);
export const adContactName = (k: AdContact, lang: Lang) => pick(CONTACT[k], lang);
export const adWarnLabel = (kind: string, lang: Lang) => (WARN_LABEL[kind] ? pick(WARN_LABEL[kind], lang) : kind);
export const adWarnHint = (kind: string, lang: Lang) => (WARN_HINT[kind] ? pick(WARN_HINT[kind], lang) : '');

const S = {
  ar: {
    prepare: '📣 جهّز إعلان', title: (code: string) => `إعلان ${code}`, where: 'هتنشر فين؟', lang: 'اللغة', price: 'السعر', contact: 'التواصل',
    logo: 'لوجو الشركة على الصور', hooks: 'جملة جذب (من بيانات الوحدة)', noLogo: 'لسه مفيش لوجو للشركة: الصور هتطلع من غيره. صاحب الشركة يقدر يضيفه من الإعدادات.',
    adText: 'نص الإعلان (عدّل براحتك)', adTextShort: 'نص الإعلان', adTitle: 'العنوان', adDescription: 'الوصف (عدّل براحتك)', descShort: 'الوصف',
    copyTitle: '📋 انسخ العنوان', copyDescription: '📋 انسخ الوصف', copyText: '📋 انسخ النص',
    warnTitle: '⚠️ راجع الأجزاء المعلّمة قبل النشر (مجرد تنبيه):',
    photos: (n: number) => `اختار الصور (أول صورة هي الغلاف، الحد ${n})`, noPhotos: 'مفيش صور للوحدة دي.', pickOne: 'اختار صورة واحدة على الأقل.', maxPhotos: (n: number) => `الحد ${n} صور.`,
    photo: (n: number) => `صورة ${n}`, cover: 'الغلاف',
    share: '📤 شارك الصور والنص', save: '⬇️ احفظ الصور', saved: 'الصور اتحفظت في المعرض.', saveFailed: 'الصور ماتحفظتش. جرب تاني.',
    editCompound: '✏️ عدّل وصف الكمبوند لشركتك',
  },
  en: {
    prepare: '📣 Prepare ad', title: (code: string) => `Ad for ${code}`, where: 'Where will you post?', lang: 'Language', price: 'Price', contact: 'Contact',
    logo: 'Agency logo on photos', hooks: "Hook (from the unit's data)", noLogo: 'No agency logo yet: photos go without it. The agency owner can add it in Settings.',
    adText: 'Ad text (edit freely)', adTextShort: 'Ad text', adTitle: 'Title', adDescription: 'Description (edit freely)', descShort: 'Description',
    copyTitle: '📋 Copy title', copyDescription: '📋 Copy description', copyText: '📋 Copy text',
    warnTitle: '⚠️ Check the marked parts before posting (a warning only):',
    photos: (n: number) => `Pick the photos (the first is the cover, up to ${n})`, noPhotos: 'This unit has no photos.', pickOne: 'Pick at least one photo.', maxPhotos: (n: number) => `Up to ${n} photos.`,
    photo: (n: number) => `Photo ${n}`, cover: 'Cover',
    share: '📤 Share photos and text', save: '⬇️ Save photos', saved: 'The photos are saved to your gallery.', saveFailed: 'The photos were not saved. Try again.',
    editCompound: '✏️ Edit the compound text for your agency',
  },
};

export const adt = (lang: Lang) => S[lang === 'en' ? 'en' : 'ar'];
