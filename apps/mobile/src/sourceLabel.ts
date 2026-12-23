import { soloText } from './soloAccount';
import type { Lang } from '@wehdathub/shared';

// The lead sources the server stores by English name (WehdatHub-Server domain/leadStages.js SOURCES); other text is shown as typed.
const AR: Record<string, string> = {
  WhatsApp: 'واتساب', Facebook: 'فيسبوك', Instagram: 'إنستجرام', TikTok: 'تيك توك', Google: 'جوجل', 'OLX-Dubizzle': 'أوليكس-دوبيزل',
  'Property Finder': 'بروبرتي فايندر', Bayut: 'بيوت', Nawy: 'نوّي', Referral: 'ترشيح', 'Walk-in': 'زيارة الشركة', Call: 'مكالمة',
  'Cold Call': 'قوائم المكالمات', 'Unit link': 'لينك وحدة',
};

/** A lead source in the person's language; '-' is a lead with no source. */
export const sourceLabel = (source: string, lang: Lang): string =>
  source === '-' || !source ? (lang === 'ar' ? 'من غير مصدر' : 'No source') : lang === 'ar' ? soloText(AR[source] ?? source) : source;

/** As `sourceLabel`, with the source report's "—" row named. */
export const sourceName = (source: string, lang: 'ar' | 'en') => (source === '—' ? (lang === 'ar' ? 'من غير مصدر' : 'No source') : sourceLabel(source, lang));
