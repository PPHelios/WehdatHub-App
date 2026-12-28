import { Linking } from 'react-native';
import { AR_LOCALE, arCount, formatEgp, ltr, type Lang, type OwnerKpi, type OwnerReason, type OwnerTarget, type OwnerTone } from '@wehdathub/shared';
import type { BadgeTone } from './components/SectionCard';
import { API_BASE_URL } from './config';
import type { IconName } from './components/Icon';
import { labelOf, odt, ownerStrings, type OwnerKey } from './ownerDashText';
import { usePrefs } from './prefs';
import type { Screen } from './push';

// Rules and words shared by the platform owner's pages: figures, changes, and where a tile, a need or an alert leads.

/** 12,345 (at most 2 decimals), or a dash when the number is not known. */
export const num = (v: number | null | undefined): string => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 2 }));
export const egp = (lang: Lang, v: number | null | undefined): string => (v === null || v === undefined ? '—' : `${v < 0 ? ltr(`-${formatEgp(-v)}`) : formatEgp(v)} ${odt(lang, 'egp')}`);

const NOUNS = {
  person: [['شخص واحد', 'شخصين', 'أشخاص', 'شخص'], ['person', 'people']],
  time: [['مرة واحدة', 'مرتين', 'مرات', 'مرة'], ['time', 'times']],
  agency: [['شركة واحدة', 'شركتين', 'شركات', 'شركة'], ['agency', 'agencies']],
  day: [['يوم واحد', 'يومين', 'أيام', 'يوم'], ['day', 'days']],
  month: [['شهر واحد', 'شهرين', 'شهور', 'شهر'], ['month', 'months']],
  error: [['عطل واحد', 'عطلين', 'أعطال', 'عطل'], ['error', 'errors']],
  unit: [['وحدة واحدة', 'وحدتين', 'وحدات', 'وحدة'], ['unit', 'units']],
  lead: [['ليد واحد', 'ليدين', 'ليدز', 'ليد'], ['lead', 'leads']],
} as const;
/** "3 people" / «3 أشخاص». */
export function counted(lang: Lang, n: number, noun: keyof typeof NOUNS): string {
  const [ar, en] = NOUNS[noun];
  return lang === 'ar' ? arCount(n, ar[0], ar[1], ar[2], ar[3], num) : `${num(n)} ${en[n === 1 ? 0 : 1]}`;
}

const months: Partial<Record<Lang, Intl.DateTimeFormat>> = {};
/** "Dec 2026" from "2026-12" or "2026-12-01". The month as the server counted it, whatever the phone's time zone. */
export function monthText(lang: Lang, month: string): string {
  const d = new Date(`${String(month).slice(0, 7)}-15T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(month);
  return (months[lang] ??= new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { month: lang === 'ar' ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' })).format(d);
}

const PLAN_NAMES: Record<string, Record<Lang, string>> = {
  solo: { ar: 'فريلانسر', en: 'Freelancer' }, team: { ar: 'فريق', en: 'Team' }, office: { ar: 'مكتب', en: 'Office' }, agency: { ar: 'شركة', en: 'Agency' },
  free: { ar: 'مجاني', en: 'Free' }, trial: { ar: 'تجربة', en: 'Trial' }, trial_team: { ar: 'تجربة فريق', en: 'Team trial' },
};
/** The plans the owner can give, smallest first. */
export const PAID_PLANS = ['solo', 'team', 'office', 'agency'] as const;
export const planName = (lang: Lang, id: string | null | undefined): string => (id ? PLAN_NAMES[id]?.[lang] ?? id : '—');

export const TONE: Record<OwnerTone, { badge: BadgeTone; icon?: IconName }> = {
  good: { badge: 'ok', icon: 'check' }, warn: { badge: 'warn', icon: 'minus' }, bad: { badge: 'critical', icon: 'alert' }, neutral: { badge: 'neutral' },
};

const PERIOD: Partial<Record<string, OwnerKey>> = { monthly_revenue: 'vsMonth', paying: 'vsMonth', trial_paid: 'vsMonth', active_agencies: 'vsWeek', active_people: 'vsWeek', people_errors: 'vsWeek' };

/** Targets typed and kept as a percent, whatever unit the number itself comes in. */
export const PCT_TARGETS: ReadonlySet<string> = new Set(['trial_paid', 'uptime']);

/** Why an agency needs attention, with its numbers: "Trial ends in 2 days, no payment yet". */
export function reasonText(lang: Lang, r: OwnerReason): string {
  const n = (key: string) => (typeof r[key] === 'number' ? (r[key] as number) : null);
  const days = n('days');
  const when = (key: 'inDays' | 'agoDays') => (days ? odt(lang, key, { d: counted(lang, days, 'day') }) : odt(lang, 'todayWord'));
  switch (r.id) {
    case 'quiet': return days === null ? odt(lang, 'r_never') : odt(lang, 'r_quiet', { d: counted(lang, days, 'day') });
    case 'trial_ending': return odt(lang, 'r_trial_ending', { d: when('inDays') });
    case 'plan_ending': return odt(lang, 'r_plan_ending', { d: when('inDays') });
    case 'lapsed': return odt(lang, r.was === 'trial' ? 'r_trial_lapsed' : 'r_lapsed', { d: when('agoDays') });
    case 'usage_drop': return odt(lang, 'r_usage_drop', { a: num(n('prevWeek')), b: num(n('week')) });
    case 'errors': return odt(lang, 'r_errors', { n: counted(lang, n('n') ?? 0, 'error') });
    default: return labelOf(lang, 'r', r.id);
  }
}

/** Everything a tile says: on screen and, with words in place of arrows, for a screen reader. */
export function kpiText(k: OwnerKpi, lang: Lang) {
  const show = (v: number | null) => (v === null ? '—' : k.unit === 'pct' ? `${num(v)}%` : num(v));
  const x = (key: string) => k.extra?.[key];
  const has = (key: string) => typeof x(key) === 'number';
  // Trials that paid come as a count until there are ten trials to take a share of.
  const total = k.id === 'trial_paid' && k.unit === 'count' ? 'trials' : k.id === 'active_agencies' ? 'total' : null;
  const value = total && k.value !== null && has(total) ? odt(lang, 'of', { a: num(k.value), b: num(x(total)) }) : show(k.value);

  let change: { text: string; spoken: string } | null = null;
  if (k.value !== null && k.prev !== null) {
    const d = Math.round((k.value - k.prev) * 100) / 100;
    const share = k.unit === 'egp' && k.prev > 0 ? Math.round((100 * Math.abs(d)) / k.prev) : 0;
    // A percent that moved is told in points: "5%" could also mean a twentieth of what it was.
    const size = share ? `${share}%` : k.unit === 'pct' ? odt(lang, 'points', { n: num(Math.abs(d)) }) : num(Math.abs(d));
    const than = odt(lang, PERIOD[k.id] ?? 'vsBefore');
    change = d === 0
      ? { text: `${odt(lang, 'same')} ${than}`, spoken: `${odt(lang, 'same')} ${than}` }
      : { text: `${`${d > 0 ? '▲' : '▼'} ${size}`} ${than}`, spoken: `${odt(lang, d > 0 ? 'up' : 'down', { n: size })} ${than}` };
  }

  const extra = k.id === 'monthly_revenue' && has('collected') ? odt(lang, 'x_collected', { n: num(x('collected')) })
    : k.id === 'paying' && has('new') && has('lost') ? odt(lang, 'x_paying', { a: num(x('new')), b: num(x('lost')) })
    : k.id === 'active_people' && has('day') && has('month') ? odt(lang, 'x_people', { a: num(x('day')), b: num(x('month')) })
    : k.id === 'trial_paid' && k.unit === 'pct' && has('paid') && has('trials') ? odt(lang, 'of', { a: num(x('paid')), b: num(x('trials')) })
    : k.id === 'at_risk' && x('watch') ? odt(lang, 'x_watch', { n: num(x('watch')) })
    : k.id === 'people_errors' && has('active') ? odt(lang, 'x_active', { n: num(x('active')) })
    : k.id === 'uptime' ? (k.value === null ? odt(lang, 'noData') : has('downMinutes') ? odt(lang, 'x_down', { n: num(x('downMinutes')) }) : null)
    : null;
  const target = k.target === null ? null : odt(lang, 'target', { n: PCT_TARGETS.has(k.id) ? `${num(k.target)}%` : num(k.target) });
  const label = labelOf(lang, 'kpi', k.id);
  const state = k.tone === 'neutral' ? null : odt(lang, `tone_${k.tone}`);
  const spoken = [`${label}: ${value}${k.unit === 'egp' && k.value !== null ? ` ${odt(lang, 'egp')}` : ''}`, change?.spoken, extra, target, state].filter(Boolean).join(', ');
  return { label, value, change: change?.text ?? null, note: [extra, target].filter(Boolean).join(' · ') || null, spoken };
}

/** The owner tabs that replace the broker's own while owner mode is on. */
export const OWNER_TABS = [
  { key: 'OwnerToday', icon: 'dashboard', label: 'today' },
  { key: 'OwnerAgencies', icon: 'building', label: 'agencies' },
  { key: 'OwnerMoney', icon: 'money', label: 'money' },
  { key: 'OwnerProblems', icon: 'bug', label: 'inbox' },
  { key: 'OwnerMore', icon: 'more', label: 'more' },
] as const satisfies readonly { key: string; icon: IconName; label: OwnerKey }[];
export type OwnerTabKey = (typeof OWNER_TABS)[number]['key'];
export const ownerTabLabel = (key: OwnerKey) => ({ ar: ownerStrings.ar[key], en: ownerStrings.en[key] });

/** What a link asks an owner tab to show. `at` makes a second tap on the same link count again. */
export type OwnerTabParams = { filter?: string; at?: number } | undefined;
export type OwnerPlace =
  | { name: 'Tabs'; params: { screen: OwnerTabKey; params?: OwnerTabParams } }
  | { name: 'OwnerAgency'; params: { id: string; name?: string } }
  | { name: 'OwnerGrowth'; params: undefined }
  | { name: 'OwnerQuality'; params: undefined }
  | { name: 'OwnerDeletions'; params: undefined }
  | { name: 'OwnerSettings'; params: undefined };

const tab = (screen: OwnerTabKey, filter?: string): OwnerPlace => ({ name: 'Tabs', params: { screen, params: { filter, at: Date.now() } } });

/** The app screen for a tile or a need; null when it is a page of the website. */
export function placeOf(target: OwnerTarget): OwnerPlace | null {
  switch (target.screen) {
    case 'agencies': return tab('OwnerAgencies', target.filter);
    case 'agency': return target.id ? { name: 'OwnerAgency', params: { id: target.id } } : tab('OwnerAgencies', target.filter);
    case 'money': return tab('OwnerMoney', target.filter);
    case 'problems': return tab('OwnerProblems', target.filter);
    case 'growth': return { name: 'OwnerGrowth', params: undefined };
    case 'quality': return { name: 'OwnerQuality', params: undefined };
    // The server still points this need at the website; the app has its own list.
    default: return target.path?.includes('section=deletions') ? { name: 'OwnerDeletions', params: undefined }
      : target.path?.includes('section=settings') ? { name: 'OwnerSettings', params: undefined } : null;
  }
}

/** The screen for the address of an owner alert (/app/owner...), or null when the address is something else. */
export function ownerPlace(url: string): OwnerPlace | null {
  const m = /\/app\/owner(?:\/agencies\/([A-Za-z0-9-]{1,60}))?\/?(?:\?([^#]*))?(?:#.*)?$/.exec(url);
  if (!m) return null;
  if (m[1]) return { name: 'OwnerAgency', params: { id: m[1] } };
  const asked = /(?:^|&)tab=([a-z]+)/.exec(m[2] ?? '')?.[1];
  if (asked === 'errors' || asked === 'reports') return tab('OwnerProblems', asked);
  return placeOf({ screen: (asked ?? '') as OwnerTarget['screen'] }) ?? tab('OwnerToday');
}

/** Kept by the tabs screen: whether the owner's tabs are the ones on screen, and the first of the broker's own. */
export const ownerTabs: { shown: boolean; brokerFirst: string } = { shown: false, brokerFirst: 'Search' };

type Navigate = (name: string, params?: unknown, options?: { pop?: boolean }) => void;
export const isOwnerPlace = (s: { name: string }) => s.name === 'Tabs' || s.name.startsWith('Owner') && s.name !== 'Owner';

/** Swaps the owner's tabs for the broker's own, on their first tab. */
export function workAsBroker(navigate: Navigate) {
  usePrefs.getState().setWorkAsBroker(true);
  navigate('Tabs', { screen: ownerTabs.brokerFirst });
}

/**
 * Opens the screen an alert or a link points to. An owner page also turns owner mode on, or its tab would not be there to open.
 * This gives no access: the owner tabs and pages show only to the person the server calls the platform owner.
 */
export function openPlace(navigate: Navigate, s: Screen) {
  if (isOwnerPlace(s) && usePrefs.getState().workAsBroker) usePrefs.getState().setWorkAsBroker(false);
  // From a page above the tabs, go back to them rather than putting a second set of tabs on top.
  if (s.name === 'Tabs') navigate(s.name, s.params, { pop: true });
  else navigate(s.name, s.params);
}

/** Opens a tile's or a need's target: a screen of the app, or the website for what only the website handles. */
export function openTarget(navigate: Navigate, target: OwnerTarget) {
  const place = placeOf(target);
  if (place) return openPlace(navigate, place);
  if (target.path?.startsWith('/') && !target.path.startsWith('//')) Linking.openURL(`${API_BASE_URL}${target.path}`).catch(() => undefined);
  return undefined;
}
