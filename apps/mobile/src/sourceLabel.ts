import { soloText } from './soloAccount';
import type { Lang } from '@wehdathub/shared';

// The lead sources the server stores by English name (WehdatHub-Server domain/leadStages.js SOURCES); other text is shown as typed.
const AR: Record<string, string> = {
  whatsapp: 'واتساب', facebook: 'فيسبوك', instagram: 'إنستجرام', tiktok: 'تيك توك', google: 'جوجل', 'olx-dubizzle': 'دوبيزل',
  'property finder': 'بروبرتي فايندر', bayut: 'بيوت', nawy: 'نوّي', referral: 'ترشيح', 'walk-in': 'زيارة الشركة', call: 'مكالمة واردة',
  'cold call': 'قوائم المكالمات', 'unit link': 'لينك وحدة', app: 'التطبيق', other: 'أخرى', unknown: 'من غير مصدر',
};
const EN: Record<string, string> = {
  'olx-dubizzle': 'Dubizzle',
  call: 'Inbound call',
  unknown: 'No source',
};

/** A lead source in the person's language; '-' is a lead with no source. */
export const sourceLabel = (source: string, lang: Lang): string => {
  const s = String(source || '').trim();
  if (!s || s === '-' || s === '—') return lang === 'ar' ? 'من غير مصدر' : 'No source';
  const key = s.toLowerCase();
  return lang === 'ar' ? soloText(AR[key] ?? s) : (EN[key] ?? s);
};

/** As `sourceLabel`, with the source report's "—" row named. */
export const sourceName = (source: string, lang: 'ar' | 'en') => sourceLabel(source, lang);
