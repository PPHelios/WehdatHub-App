import { isSoloAccount, soloText } from './soloAccount';
import type { AdCompoundFilter, AdCompoundTexts, AdContact, AdLang, AdLogoPosition, AdLogoSize, AdPlatform, AdPrice, AdTextKey, Lang } from '@wehdathub/shared';

// Ad Studio words, the same as the web page (server web/routes/ads.js, domain/adWarnings.js) so a broker sees the same words on both.
type Pair = [ar: string, en: string];
const pick = (p: Pair, lang: Lang) => soloText(lang === 'en' ? p[1] : p[0]);

export const AD_PLATFORMS: AdPlatform[] = ['facebook', 'instagram', 'whatsapp', 'dubizzle', 'portal'];
export const AD_LANGS: AdLang[] = ['ar', 'en', 'both'];
export const AD_PRICES: AdPrice[] = ['show', 'request', 'down'];
export const AD_CONTACTS: AdContact[] = ['me', 'whatsapp', 'agency', 'none'];
export const adContactsFor = (solo: boolean): AdContact[] => (solo ? AD_CONTACTS.filter((c) => c !== 'agency') : AD_CONTACTS);

const PLATFORM: Record<AdPlatform, Pair> = { facebook: ['فيسبوك', 'Facebook'], instagram: ['إنستجرام', 'Instagram'], whatsapp: ['حالة واتساب', 'WhatsApp status'], dubizzle: ['دوبيزل', 'Dubizzle'], portal: ['مواقع العقارات', 'Property portals'] };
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

// The Ads page (server web/routes/adsPage.js).
const BLOCK: Record<string, Pair> = {
  hook: ['جملة بداية تشد العميل', 'Hook'], intro: ['المقدمة', 'Intro'], unit: ['بيانات الوحدة', 'Unit facts'], price: ['السعر والدفع', 'Price and payment'],
  compound: ['وصف الكمبوند', 'Compound description'], summary: ['ملخص الوحدة', 'Unit summary'], agency: ['سطر الشركة', 'Agency line'],
  code: ['كود الوحدة', 'Unit code'], contact: ['رقم التواصل', 'Contact number'], outro: ['الخاتمة', 'Closing line'],
};
const POSITION: Record<AdLogoPosition, Pair> = { tl: ['فوق شمال', 'Top left'], tr: ['فوق يمين', 'Top right'], bl: ['تحت شمال', 'Bottom left'], br: ['تحت يمين', 'Bottom right'], center: ['في النص', 'Centre'] };
const SIZE: Record<AdLogoSize, Pair> = { s: ['صغير', 'Small'], m: ['وسط', 'Medium'], l: ['كبير', 'Large'] };
const FILTER: Record<AdCompoundFilter, Pair> = { ours: ['فيها وحدات لينا', 'Our units'], custom: ['نسختنا', 'Customized'], missing: ['مفيش وصف', 'No description'], all: ['الكل', 'All'] };
const STYLE_TEXT: Record<AdTextKey, Pair> = {
  intro_ar: ['مقدمة (عربي)', 'Intro (Arabic)'], intro_en: ['مقدمة (إنجليزي)', 'Intro (English)'], outro_ar: ['خاتمة (عربي)', 'Closing line (Arabic)'], outro_en: ['خاتمة (إنجليزي)', 'Closing line (English)'],
  bio_ar: ['سطر عن الشركة (عربي)', 'Agency bio (Arabic)'], bio_en: ['سطر عن الشركة (إنجليزي)', 'Agency bio (English)'],
  about_ar: ['«عن الشركة» لدوبيزل ومواقع العقارات (عربي)', 'About us for Dubizzle and portals (Arabic)'], about_en: ['«عن الشركة» لدوبيزل ومواقع العقارات (إنجليزي)', 'About us for Dubizzle and portals (English)'],
};
const COMPOUND_FIELD: Record<keyof AdCompoundTexts, Pair> = { short_ar: ['وصف قصير (عربي)', 'Short (Arabic)'], short_en: ['وصف قصير (إنجليزي)', 'Short (English)'], long_ar: ['وصف كامل (عربي)', 'Long (Arabic)'], long_en: ['وصف كامل (إنجليزي)', 'Long (English)'] };
export const AD_POSITIONS: AdLogoPosition[] = ['tl', 'tr', 'bl', 'br', 'center'];
export const AD_SIZES: AdLogoSize[] = ['s', 'm', 'l'];
export const AD_OPACITIES = ['30', '50', '70', '85', '100'] as const;
export const AD_FILTERS: AdCompoundFilter[] = ['ours', 'custom', 'missing', 'all'];
export const AD_STYLE_TEXTS: AdTextKey[] = ['intro_ar', 'intro_en', 'outro_ar', 'outro_en', 'bio_ar', 'bio_en', 'about_ar', 'about_en'];
export const AD_COMPOUND_FIELDS: (keyof AdCompoundTexts)[] = ['short_ar', 'short_en', 'long_ar', 'long_en'];
/** Same limits as the server (services/compoundAds.js MAX). */
export const AD_COMPOUND_MAX: Record<keyof AdCompoundTexts, number> = { short_ar: 600, short_en: 600, long_ar: 1500, long_en: 1500 };
export const adBlockName = (k: string, lang: Lang) => (BLOCK[k] ? pick(BLOCK[k], lang) : k);
export const adPositionName = (k: AdLogoPosition, lang: Lang) => pick(POSITION[k], lang);
export const adSizeName = (k: AdLogoSize, lang: Lang) => pick(SIZE[k], lang);
export const adFilterName = (k: AdCompoundFilter, lang: Lang) => pick(FILTER[k], lang);
export const adStyleTextName = (k: AdTextKey, lang: Lang) => pick(STYLE_TEXT[k], lang);
export const adCompoundFieldName = (k: keyof AdCompoundTexts, lang: Lang) => pick(COMPOUND_FIELD[k], lang);

const S = {
  ar: {
    prepare: 'جهّز إعلان', title: (code: string) => `إعلان ${code}`, where: 'هتنشر فين؟', lang: 'اللغة', price: 'السعر', contact: 'التواصل',
    logo: 'لوجو الشركة على الصور', hooks: 'جملة جذب (من بيانات الوحدة)', noLogo: 'لسه مفيش لوجو للشركة: الصور هتطلع من غيره.',
    logoSettings: 'لوجو الشركة: المكان والحجم', logoMissing: 'ما قدرناش نضيف لوجو الشركة على الصور.', textKept: 'النص اللي عدّلته محفوظ.', useNewText: 'استخدم النص الجديد', addLogo: 'رفع اللوجو', changeLogo: 'غيّر اللوجو', logoOwnerOnly: 'صاحب الشركة بس يقدر يرفع اللوجو. اطلب منه يضيفه.',
    adText: 'نص الإعلان (عدّل براحتك)', adTextShort: 'نص الإعلان', adTitle: 'العنوان', adDescription: 'الوصف (عدّل براحتك)', descShort: 'الوصف',
    copyTitle: '📋 انسخ العنوان', copyDescription: '📋 انسخ الوصف', copyBoth: '📋 انسخ العنوان والوصف', copyText: '📋 انسخ النص',
    warnTitle: '⚠️ راجع الأجزاء المعلّمة قبل النشر (مجرد تنبيه):',
    photos: (n: number) => `اختار الصور (أول صورة هي الغلاف، الحد ${n})`, noPhotos: 'مفيش صور للوحدة دي.', pickOne: 'اختار صورة واحدة على الأقل.', maxPhotos: (n: number) => `الحد ${n} صور.`,
    photo: (n: number) => `صورة ${n}`, cover: 'الغلاف', makeCover: 'غلاف', coverSet: 'تم تحديث صورة الغلاف.',
    textCopiedShare: 'النص اتنسخ: الصقه تحت الصور لو مش ظاهر.',
    share: '📤 شارك الصور والنص', save: '⬇️ احفظ الصور', saved: 'الصور اتحفظت في المعرض.', saveFailed: 'الصور ماتحفظتش. جرب تاني.',
    editCompound: '✏️ عدّل وصف الكمبوند لشركتك', editStyle: '✏️ شكل الإعلان',
    ads: 'الإعلانات', adsHint: 'الإعدادات دي بتظهر في «جهّز إعلان» لكل البروكرز في الشركة.', tabCompounds: 'الكمبوندات', tabStyle: 'شكل الإعلان', tabLogo: 'اللوجو على الصور',
    search: 'اسم الكمبوند (عربي أو إنجليزي)', total: (n: number) => `${n} كمبوند`, units: (n: number) => `${n} وحدة`,
    noLinked: 'مفيش وحدات مربوطة بكمبوند لسه. دوّر على أي كمبوند من «الكل».', nothing: 'مفيش نتايج.',
    stUpdated: 'وحدات هب حدّث الوصف', stOurs: 'نسختنا', stMissing: 'مفيش وصف',
    libUpdated: '🔄 وحدات هب حدّث وصف الكمبوند ده بعد ما حفظتوا نسختكم. قارن تحت، وخد اللي يعجبك.',
    libTitle: 'وصف وحدات هب', libNone: 'لسه مفيش وصف من وحدات هب للكمبوند ده.', copyToOurs: 'انسخه لنسختنا', hashtags: 'هاشتاجات',
    ownTitle: 'نسختنا', ownUsed: 'إعلاناتنا بتستخدم النسخة دي.', libUsed: 'إعلاناتنا بتستخدم وصف وحدات هب لحد ما نعمل نسختنا.', noneUsed: 'مفيش وصف: الإعلان هيكتب اسم الكمبوند والمطور والمنطقة بس.',
    hashtagsField: 'هاشتاجات (مسافة بين كل واحد)', reviewNote: 'نسختكم بتوصل لوحدات هب للمراجعة، وممكن تتضاف للمكتبة من غير اسم الشركة.',
    saveOurs: 'احفظ نسختنا', reset: 'ارجع لوصف وحدات هب', resetAsk: 'نرجع لوصف وحدات هب ونمسح نسختنا؟', tryAd: (code: string) => `👀 شوفه في إعلان ${code}`,
    tooLong: 'فيه نص أطول من المسموح.', empty: 'اكتب وصف واحد على الأقل.', savedOk: 'اتحفظ.', checkTitle: '⚠️ اتحفظ. راجع الأجزاء المعلّمة (مجرد تنبيه):',
    parts: 'أجزاء الإعلان وترتيبها', partsHint: 'الجزء اللي مفيهوش بيانات بيختفي لوحده.', up: (n: string) => `طلّع ${n} لفوق`, down: (n: string) => `نزّل ${n} لتحت`,
    extraTags: 'هاشتاجات إضافية (مسافة بين كل واحد)', saveBtn: 'احفظ',
    position: 'المكان', size: 'الحجم', opacity: 'الشفافية', preview: 'شكل اللوجو على صورة',
    noLogoTitle: 'لسه مفيش لوجو للشركة', noLogoHint: 'ارفع لوجو الشركة وبعدها اختار مكانه هنا.',
  },
  en: {
    prepare: 'Prepare ad', title: (code: string) => `Ad for ${code}`, where: 'Where will you post?', lang: 'Language', price: 'Price', contact: 'Contact',
    logo: 'Agency logo on photos', hooks: "Hook (from the unit's data)", noLogo: 'No agency logo yet: photos go without it.',
    logoSettings: 'Agency logo: place and size', logoMissing: 'The agency logo could not be added to the photos.', textKept: 'Your edited text is kept.', useNewText: 'Use the new text', addLogo: 'Upload logo', changeLogo: 'Change the logo', logoOwnerOnly: 'Only the agency owner can upload the logo. Ask them to add it.',
    adText: 'Ad text (edit freely)', adTextShort: 'Ad text', adTitle: 'Title', adDescription: 'Description (edit freely)', descShort: 'Description',
    copyTitle: '📋 Copy title', copyDescription: '📋 Copy description', copyBoth: '📋 Copy title & description', copyText: '📋 Copy text',
    warnTitle: '⚠️ Check the marked parts before posting (a warning only):',
    photos: (n: number) => `Pick the photos (the first is the cover, up to ${n})`, noPhotos: 'This unit has no photos.', pickOne: 'Pick at least one photo.', maxPhotos: (n: number) => `Up to ${n} photos.`,
    photo: (n: number) => `Photo ${n}`, cover: 'Cover', makeCover: 'Cover', coverSet: 'Cover photo updated.',
    textCopiedShare: 'Text copied: paste it under the photos if missing.',
    share: '📤 Share photos and text', save: '⬇️ Save photos', saved: 'The photos are saved to your gallery.', saveFailed: 'The photos were not saved. Try again.',
    editCompound: '✏️ Edit the compound text for your agency', editStyle: '✏️ Ad style',
    ads: 'Ads', adsHint: 'These settings shape Prepare ad for every broker in the agency.', tabCompounds: 'Compounds', tabStyle: 'Ad style', tabLogo: 'Logo on photos',
    search: 'Compound name (Arabic or English)', total: (n: number) => `${n} compounds`, units: (n: number) => `${n} units`,
    noLinked: 'No units linked to a compound yet. Search any compound under All.', nothing: 'Nothing found.',
    stUpdated: 'Wehdat Hub updated', stOurs: 'Ours', stMissing: 'Missing',
    libUpdated: "🔄 Wehdat Hub updated this compound's text after you saved yours. Compare below and keep what you like.",
    libTitle: 'Wehdat Hub version', libNone: 'No Wehdat Hub text for this compound yet.', copyToOurs: 'Copy to ours', hashtags: 'Hashtags',
    ownTitle: 'Our version', ownUsed: 'Our ads use this version.', libUsed: 'Our ads use the Wehdat Hub text until we write our own.', noneUsed: 'No text: the ad shows only the compound, developer and area.',
    hashtagsField: 'Hashtags (space between each)', reviewNote: "Your version reaches Wehdat Hub for review and may be added to the library without your agency's name.",
    saveOurs: 'Save our version', reset: 'Back to the Wehdat Hub version', resetAsk: 'Go back to the Wehdat Hub text and delete our version?', tryAd: (code: string) => `👀 See it in the ad for ${code}`,
    tooLong: 'A text is longer than allowed.', empty: 'Write at least one description.', savedOk: 'Saved.', checkTitle: '⚠️ Saved. Check the marked parts (a warning only):',
    parts: 'Ad parts and their order', partsHint: 'A part with no data is left out on its own.', up: (n: string) => `Move ${n} up`, down: (n: string) => `Move ${n} down`,
    extraTags: 'Extra hashtags (space between each)', saveBtn: 'Save',
    position: 'Position', size: 'Size', opacity: 'Opacity', preview: 'The logo on a sample photo',
    noLogoTitle: 'No agency logo yet', noLogoHint: 'Upload it, then choose its place here.',
  },
};

export const adt = (lang: Lang) => {
  const words = S[lang === 'en' ? 'en' : 'ar'];
  return isSoloAccount() ? (Object.fromEntries(Object.entries(words).map(([k, v]) => [k, typeof v === 'string' ? soloText(v) : v])) as typeof words) : words;
};
