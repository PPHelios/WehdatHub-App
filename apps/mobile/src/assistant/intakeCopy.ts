import type { Lang, SearchHomePriority } from '@wehdathub/shared';

const reasons: Record<string, [string, string]> = {
  password_changed: ['صاحب الصفحة غيّر باسورد فيسبوك.', 'The Page owner changed their Facebook password.'],
  removed: ['الشخص اللي رابط الصفحة فقد صلاحيته عليها.', 'The person who connected the Page lost access.'],
  checkpoint: ['فيسبوك عايز الشخص اللي رابط الصفحة يأكد هويته.', 'Facebook needs the person who connected the Page to confirm their identity.'],
  permission: ['صلاحية الليدز على الصفحة ناقصة.', 'The Page’s leads permission is missing.'],
  token_expired: ['صلاحية ربط الصفحة بفيسبوك خلصت.', 'The Facebook Page access token expired.'],
  token_invalid: ['ربط الصفحة بفيسبوك وقف أو التوكن اتلغى.', 'The Page connection stopped working or its token expired or was cancelled.'],
};

export function intakeChannels(p: SearchHomePriority) {
  try {
    const rows: unknown = JSON.parse(String(p.extra?.channels ?? '[]'));
    if (!Array.isArray(rows)) return [];
    return rows.filter((r): r is { id: string; name: string; reason: string } =>
      r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.reason === 'string');
  } catch { return []; }
}

export function intakeReason(reason: string, lang: Lang) {
  return (reasons[reason] ?? reasons.token_invalid)[lang === 'ar' ? 0 : 1];
}

export function intakeTitle(lang: Lang, failed = false) {
  return failed
    ? (lang === 'ar' ? 'طلبات ليدز ماوصلتش مؤخرًا' : 'Recent failed lead submissions')
    : (lang === 'ar' ? 'ربط فيسبوك وقف' : 'Facebook connection stopped');
}

export function failedIntakeChannels(p: SearchHomePriority): { id: string; name: string; count: number }[] {
  try {
    const rows: unknown = JSON.parse(String(p.extra?.failedChannels ?? '[]'));
    return Array.isArray(rows) ? rows.filter(r => r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.count === 'number') : [];
  } catch { return []; }
}
