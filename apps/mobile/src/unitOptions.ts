import type { Lang } from '@wehdathub/shared';

type Opt = { value: string; ar: string; en: string };
export const PROPERTY_TYPES: Opt[] = [
  { value: 'apartment', ar: 'شقة', en: 'Apartment' }, { value: 'duplex', ar: 'دوبلكس', en: 'Duplex' }, { value: 'penthouse', ar: 'بنتهاوس', en: 'Penthouse' },
  { value: 'studio', ar: 'ستوديو', en: 'Studio' }, { value: 'chalet', ar: 'شاليه', en: 'Chalet' }, { value: 'villa', ar: 'فيلا', en: 'Villa' },
  { value: 'townhouse', ar: 'تاون هاوس', en: 'Townhouse' }, { value: 'twin_villa', ar: 'توين هاوس', en: 'Twin house' }, { value: 'i_villa', ar: 'آي فيلا', en: 'i-Villa' },
  { value: 'office', ar: 'مكتب', en: 'Office' }, { value: 'shop', ar: 'محل', en: 'Shop' }, { value: 'clinic', ar: 'عيادة', en: 'Clinic' }, { value: 'land', ar: 'أرض', en: 'Land' }, { value: 'roof', ar: 'روف', en: 'Roof' },
];
export const FINISHING: Opt[] = [
  { value: 'core_and_shell', ar: 'على الطوب (بدون تشطيب)', en: 'Core & shell' }, { value: 'semi_finished', ar: 'نصف تشطيب', en: 'Semi-finished' }, { value: 'fully_finished', ar: 'تشطيب كامل', en: 'Fully finished' },
  { value: 'super_lux', ar: 'سوبر لوكس', en: 'Super lux' }, { value: 'ultra_super_lux', ar: 'ألترا سوبر لوكس', en: 'Ultra super lux' },
];
export const FURNISHING: Opt[] = [
  { value: 'furnished', ar: 'مفروشة', en: 'Furnished' }, { value: 'semi_furnished', ar: 'نص مفروش', en: 'Semi-furnished' }, { value: 'unfurnished', ar: 'مش مفروشة', en: 'Unfurnished' },
  { value: 'ac_kitchen', ar: 'تكييفات ومطبخ', en: 'ACs & kitchen' }, { value: 'ac', ar: 'تكييفات', en: 'ACs' }, { value: 'kitchen', ar: 'مطبخ', en: 'Kitchen' },
];
/** Types the server also stores (domain/describe.js TYPE_LABELS) that the add form does not offer as chips: labels only. */
const MORE_TYPES: Opt[] = [
  { value: 'commercial', ar: 'وحدة تجارية', en: 'Commercial unit' }, { value: 'triplex', ar: 'تريبلكس', en: 'Triplex' },
  { value: 'triplex_roof', ar: 'تريبلكس روف', en: 'Triplex with roof' }, { value: 'sky_loft', ar: 'سكاي لوفت', en: 'Sky loft' },
  { value: 'basement', ar: 'بدروم', en: 'Basement' }, { value: 'maisonette', ar: 'مازونيت', en: 'Maisonette' },
];
export const ALL_TYPES: Opt[] = [...PROPERTY_TYPES, ...MORE_TYPES];
/** Unit status (listings.status). */
export const UNIT_STATUS: Opt[] = [
  { value: 'active', ar: 'متاحة', en: 'Available' }, { value: 'sold', ar: 'اتباعت', en: 'Sold' },
  { value: 'archived', ar: 'أرشيف', en: 'Archived' }, { value: 'draft', ar: 'مسودة', en: 'Draft' }, { value: 'deleted', ar: 'ممسوحة', en: 'Deleted' },
];
/** Viewing status (services/viewings.js; same words as the website's lead page). */
export const VIEWING_STATUS: Opt[] = [
  { value: 'proposed', ar: 'متحدد', en: 'Scheduled' }, { value: 'confirmed', ar: 'مؤكّد', en: 'Confirmed' },
  { value: 'reschedule', ar: 'محتاج ميعاد تاني', en: 'Reschedule requested' }, { value: 'attended', ar: 'العميل حضر', en: 'Attended' },
  { value: 'no_show', ar: 'العميل ماحضرش', en: 'No-show' }, { value: 'cancelled', ar: 'اتلغت', en: 'Cancelled' },
  // A viewing follow-up with no calendar booking (answer lists only).
  { value: 'planned', ar: 'متابعة من غير حجز', en: 'Follow-up only' },
];
export const options = (list: Opt[], lang: Lang) => list.map((o) => ({ value: o.value, label: lang === 'ar' ? o.ar : o.en }));

/** The label of one stored value (finishing, furnishing, type), or the value itself when it is not on the list. */
export const labelOf = (list: Opt[], value: string | null | undefined, lang: Lang): string | null => {
  if (!value) return null;
  const o = list.find((x) => x.value === value);
  return o ? (lang === 'ar' ? o.ar : o.en) : value.replace(/_/g, ' ');
};
