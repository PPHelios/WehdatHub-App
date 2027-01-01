import type { SentLinksParams } from './navigation';
import type { Nav, NavItem, NavLabel, Rights } from '@wehdathub/shared';
import { ICON_NAMES } from './components/Icon';
import type { IconName } from './components/Icon';
import { navPlan, TAB_ICON } from './roleNav';
import type { MoreScreenName, TabKey } from './roleNav';

/** Mobile uses the server menu for visibility and arranges the bar around Search. */
/** The server's tab names the app can open (anything else is skipped, never crashes). */
const TAB_BY_APP: Record<string, TabKey> = { Search: 'Search', Map: 'Map', AddUnit: 'AddUnit', Leads: 'Leads', Units: 'Units', Calendar: 'Calendar', Team: 'Team', Owners: 'Owners', Settings: 'Settings', Dashboard: 'Dashboard', More: 'More' };

/** The screens a More row can open. */
const SCREENS: ReadonlySet<string> = new Set<MoreScreenName>([
  'Calendar', 'SentLinks', 'Team', 'Ask', 'Notifications', 'Inbox', 'ClientRequests', 'ReviewList', 'Owners', 'Requests', 'ActivityLog', 'Dashboard', 'Deals', 'Projects', 'Library', 'Compare',
  'Plan', 'Usage', 'Commissions', 'Sources', 'Campaigns', 'Portal', 'Prices', 'WinLoss', 'Report', 'UnitsList', 'LeadsList', 'MapList', 'AddUnit', 'WhatsAppImport',
  'LeadRules', 'Pipeline', 'ColdCalls', 'Leases', 'SavedSearches', 'Settings',
  'ClientsHub', 'ProjectsHub', 'TrackingHub', 'DealsHub', 'AdminHub', 'ReportsHub', 'SettingsHub', 'Ads', 'UnitsConfirm', 'PaymentOffers', 'BudgetFit',
]);

/** Where a website payment address (/app/payment...) opens in the app, or null when the address is something else. */
export type PaymentPlace =
  | { name: 'PaymentCalculator'; params: { unit?: string; project?: string; lead?: string } }
  | { name: 'PaymentOffer'; params: { id: string } }
  | { name: 'PaymentOffers'; params: { lead?: string; status?: 'needs_approval' } }
  | { name: 'BudgetFit'; params: { lead?: string; project?: string } };

export function paymentPlace(url: string): PaymentPlace | null {
  const m = /\/app\/payment(\/offers(?:\/([A-Za-z0-9-]{1,60}))?|\/fit)?\/?(?:\?([^#]*))?(?:#.*)?$/.exec(url);
  if (!m) return null;
  const query = m[3] ?? '';
  const of = (key: string) => {
    const value = new RegExp(`(?:^|&)${key}=([A-Za-z0-9-]{1,60})(?:&|$)`).exec(query)?.[1];
    return value ? { [key]: value } : {};
  };
  if (m[2]) return { name: 'PaymentOffer', params: { id: m[2] } };
  if (m[1] === '/fit') return { name: 'BudgetFit', params: { ...of('lead'), ...of('project') } };
  const waiting = /(?:^|&)(?:status=needs_approval|filter=waiting|waiting=1)(?:&|$)/.test(query);
  if (m[1]) return { name: 'PaymentOffers', params: { ...of('lead'), ...(waiting ? { status: 'needs_approval' as const } : {}) } };
  const target = { ...of('unit'), ...of('project') };
  // With neither there is nothing to calculate on: the offers of that lead, or all of them.
  return Object.keys(target).length ? { name: 'PaymentCalculator', params: { ...target, ...of('lead') } } : { name: 'PaymentOffers', params: of('lead') };
}

export function linksPlace(s: string): { name: 'Links'; params: SentLinksParams } | null {
  const links = /\/app\/links(?:\?([^#]*))?(?:#.*)?$/.exec(s);
  if (links) {
    let query: URLSearchParams;
    try {
      query = new URLSearchParams(links[1]);
    } catch {
      return { name: 'Links', params: {} };
    }
    const focus = query.get('focus');
    if (focus && /^(unit|compare|offer):[A-Za-z0-9-]{1,128}$/.test(focus)) return { name: 'Links', params: { focus } };
    const search = query.get('q');
    const opened = query.get('status') === 'opened';
    const days = Number(query.get('days'));
    return { name: 'Links', params: { ...(search && !search.includes('\uFFFD') ? { search } : {}), ...(opened ? { opened } : {}), ...([7, 30, 90].includes(days) ? { days } : {}) } };
  }
  return null;
}

/** The website's icon names the app draws under another name. */
const ICON_ALIAS: Record<string, IconName> = { home: 'today', plus: 'add' };
const ICONS: ReadonlySet<string> = new Set<string>(ICON_NAMES);

/** The app's icon for a server icon name (the same names as the website); an unknown name draws the menu icon. */
export function iconFor(name: string): IconName {
  if (ICON_ALIAS[name]) return ICON_ALIAS[name];
  return ICONS.has(name) ? (name as IconName) : 'more';
}

/** Search is the filled centre shortcut on mobile. */
export interface TabSpec { key: TabKey; icon: IconName; label?: NavLabel; fab?: boolean }

/** Groups that start open before the person's own choice. */
export const GROUP_OPEN: ReadonlySet<string> = new Set(['clients', 'inventory']);

/** The server menu to use, or null when the older role logic applies (old server, or the product owner). */
export function usableNav(nav: Nav | undefined | null): Nav | null {
  if (!nav || !Array.isArray(nav.tabs) || !Array.isArray(nav.groups) || nav.role === 'crm') return null;
  return nav.tabs.some((t) => t.app && TAB_BY_APP[t.app]) ? nav : null;
}

const MENU_TABS: Partial<Record<string, TabKey>> = {
  LeadsList: 'Leads', UnitsList: 'Units', MapList: 'Map', Calendar: 'Calendar', Dashboard: 'Dashboard',
  Team: 'Team', Owners: 'Owners', Settings: 'Settings', AddUnit: 'AddUnit',
};

/** The server says which pages are tabs of another one (`inside` on every item): its bar and rows are then used as they are, the same as the website's. */
export const isFolded = (nav: Nav | undefined | null): boolean => Boolean(usableNav(nav)?.groups.some((g) => g.items.some((i) => i.inside !== undefined)));

/** Preserve server-visible destinations and balance both sides of the Search shortcut. */
export function tabPlan(nav: Nav | undefined | null, rights: Rights): { tabs: TabSpec[]; initial: TabKey } {
  const n = usableNav(nav);
  if (n && isFolded(n)) {
    const tabs = n.tabs.flatMap((tab): TabSpec[] => {
      const key = tab.app ? TAB_BY_APP[tab.app] : undefined;
      return key && (key !== 'AddUnit' || rights.addUnits) ? [{ key, icon: iconFor(tab.icon), label: tab.label, fab: Boolean(tab.fab) }] : [];
    });
    return { tabs, initial: rights.dataEntry ? 'Units' : 'Search' };
  }
  // Data entry's bar comes from the role: Search is a side tab and the centre button (AddUnit) adds units.
  if (!n || rights.dataEntry) {
    const p = navPlan(rights);
    return { tabs: p.tabs.map((key) => ({ key, icon: TAB_ICON[key], fab: key === 'AddUnit' || (key === 'Search' && !rights.dataEntry) })), initial: p.initial };
  }
  const tabs: TabSpec[] = [];
  const publishedSearch = n.tabs.find((tab) => tab.app === 'Search');
  const search: TabSpec = { key: 'Search', icon: 'search', label: publishedSearch?.label, fab: true };
  for (const tab of n.tabs) {
    const key = tab.app ? TAB_BY_APP[tab.app] : undefined;
    if (key && key !== 'Search' && (key !== 'AddUnit' || rights.addUnits)) {
      tabs.push({ key, icon: iconFor(tab.icon), label: tab.label });
    }
  }
  if (tabs.length % 2 !== 0) {
    const existing = new Set(tabs.map((tab) => tab.key));
    const items = n.groups.flatMap((group) => group.items);
    const order: TabKey[] = n.role === 'manager' ? ['Dashboard', 'Units', 'Map'] : ['Units', 'Leads', 'Map'];
    const extra = order.find((key) => !existing.has(key) && items.some((item) => MENU_TABS[item.app ?? ''] === key));
    if (extra && n.role !== 'data_entry') {
      const item = items.find((row) => MENU_TABS[row.app ?? ''] === extra);
      tabs.splice(Math.max(0, tabs.length - 1), 0, { key: extra, icon: TAB_ICON[extra], label: item?.label });
    } else {
      const key = existing.has('More') ? 'Settings' : 'More';
      if (existing.has(key)) tabs.splice(tabs.findIndex((tab) => tab.key === key), 1);
      else tabs.push({ key, icon: TAB_ICON[key] });
    }
  }
  tabs.splice(tabs.length / 2, 0, search);
  return { tabs, initial: 'Search' };
}

export interface MoreRow { id: string; icon: IconName; label: NavLabel; screen: MoreScreenName }
export interface MoreSection { key: string; label: NavLabel; rows: MoreRow[] }

/**
 * The grouped More list: the server's groups in order, the rows this person can open, none repeated from the bottom bar.
 * The agency switch for adding units also hides the WhatsApp import (the server refuses it as well).
 */
export function moreSections(nav: Nav | undefined | null, rights: Rights): MoreSection[] | null {
  const n = usableNav(nav);
  if (!n) return null;
  const bar = new Set(tabPlan(n, rights).tabs.map((tab) => tab.key));
  return n.groups
    .map((g) => ({
      key: g.key,
      label: g.label,
      rows: g.items
        .filter((i) => {
          if (!i.app || !SCREENS.has(i.app) || (i.key === 'waimport' && !rights.addUnits)) return false;
          const tab = MENU_TABS[i.app];
          return !tab || !bar.has(tab);
        })
        .map((i) => ({ id: i.key, icon: iconFor(i.icon), label: i.label, screen: i.app as MoreScreenName })),
    }))
    .filter((g) => g.rows.length);
}

/** A More row: its page, and the pages that are its tabs (shown under its name). */
export interface MenuRow extends MoreRow { family: string; tabs: MoreRow[] }

const opens = (i: NavItem, rights: Rights) => Boolean(i.app && SCREENS.has(i.app) && (i.key !== 'waimport' || rights.addUnits));
const rowOf = (i: NavItem): MoreRow => ({ id: i.key, icon: iconFor(i.icon), label: i.label, screen: i.app as MoreScreenName });

/** The short More list, one row per page family, the same rows as the website; null for a server that does not fold its menu. Add is in the header. */
export function menuRows(nav: Nav | undefined | null, rights: Rights): MenuRow[] | null {
  if (!nav || !isFolded(nav)) return null;
  const bar = new Set(tabPlan(nav, rights).tabs.map((tab) => tab.key));
  const items = nav.groups.flatMap((g) => g.items).filter((i) => i.key !== 'add' && opens(i, rights));
  return items
    .filter((i) => !i.inside && !bar.has(MENU_TABS[i.app ?? ''] as TabKey))
    .map((i) => ({ ...rowOf(i), label: i.row ?? i.label, family: i.family ?? i.key, tabs: items.filter((x) => x.inside === i.key).map(rowOf) }));
}

/** The pages of one family in menu order, then the server's extra tabs for it: the tabs at the top of each of them. */
export function familyRows(nav: Nav | undefined | null, rights: Rights, family: string): MoreRow[] {
  if (!nav || !isFolded(nav)) return [];
  const rows = nav.groups.flatMap((g) => g.items).filter((i) => i.family === family && opens(i, rights)).map(rowOf);
  const extra = (nav.hubExtras?.[family] ?? []).filter((i) => opens(i, rights) && !rows.some((r) => r.id === i.key)).map(rowOf);
  return [...rows, ...extra];
}

/** Rows that start a flow (a form or the assistant) rather than show a list: a hub shows them as buttons, not tabs. */
export const ACTION_SCREENS: ReadonlySet<MoreScreenName> = new Set<MoreScreenName>(['AddUnit', 'WhatsAppImport', 'Ask']);

/** One More card per server section: the screen it opens, or the section hub when it has more than one row. */
export type SectionTarget = { screen: MoreScreenName } | { section: string };

export function sectionTarget(section: MoreSection): SectionTarget {
  if (section.key === 'settings') return { screen: 'SettingsHub' };
  return section.rows.length === 1 ? { screen: section.rows[0].screen } : { section: section.key };
}

/** A section hub's rows: the section's own rows (the "add" shortcut left to the bar) then the server's extra tabs, none twice. */
export function hubRows(nav: Nav | undefined | null, rights: Rights, key: string): { label: NavLabel; rows: MoreRow[] } | null {
  const section = moreSections(nav, rights)?.find((s) => s.key === key);
  if (!section) return null;
  const rows = section.rows.filter((r) => r.id !== 'add');
  const seen = new Set(rows.map((r) => r.id));
  for (const x of nav?.hubExtras?.[key] ?? []) {
    if (!x.app || !SCREENS.has(x.app) || seen.has(x.key)) continue;
    seen.add(x.key);
    rows.push({ id: x.key, icon: iconFor(x.icon), label: x.label, screen: x.app as MoreScreenName });
  }
  return { label: section.label, rows };
}

/** A section card's icon (the website's sidebar shows its rows' icons; the app's card needs one for the whole section). */
const SECTION_ICON: Record<string, IconName> = {
  clients: 'leads', inventory: 'units', projects: 'building', search: 'search', tracking: 'link', deals: 'deal',
  team: 'team', reports: 'chart', notifications: 'bell', settings: 'settings', platform: 'tools',
};
export const sectionIcon = (section: MoreSection): IconName => SECTION_ICON[section.key] ?? section.rows[0]?.icon ?? 'more';
