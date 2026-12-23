import type { Nav, NavItem, Rights } from '@wehdathub/shared';
import { familyRows, isFolded, menuRows, tabPlan } from '../src/navFromServer';

const base: Rights = { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: true, manager: false, agencyOwner: false, dataEntry: false, teamLead: false };
const name = (s: string) => ({ ar: s, en: s });
const tab = (key: string, app: string, extra = {}) => ({ key, label: name(key), icon: key, web: `/app/${key}`, app, ...extra });
const item = (key: string, app: string | null, inside: string | null = null, family = inside ?? key, extra: Partial<NavItem> = {}): NavItem => ({ key, label: name(key), icon: key, web: `/app/${key}`, app, onBar: false, inside, family, ...extra });

/** What the server sends a manager (lib/navSpec.js), trimmed. */
const manager: Nav = {
  role: 'manager',
  tabs: [tab('team', 'Team'), tab('leads', 'Leads'), tab('search', 'Search', { fab: true }), tab('dashboard', 'Dashboard'), tab('more', 'More')],
  groups: [
    { key: 'clients', label: name('Clients'), items: [item('add', 'AddUnit'), item('leads', 'LeadsList'), item('calendar', 'Calendar'), item('pipeline', 'Pipeline', 'leads'), item('requests', 'ClientRequests'), item('searches', 'SavedSearches', 'requests'), item('portal', 'Portal', 'leads'), item('inbox', 'Inbox', 'bell', 'inbox')] },
    { key: 'inventory', label: name('Inventory'), items: [item('units', 'UnitsList'), item('confirm', 'UnitsConfirm'), item('import', null), item('waimport', 'WhatsAppImport', null, 'import')] },
    { key: 'projects', label: name('Projects'), items: [item('projects', 'Projects'), item('library', 'Library', 'projects')] },
    { key: 'reports', label: name('Reports'), items: [item('dashboard', 'Dashboard'), item('winloss', 'WinLoss', null, 'dashboard', { row: name('Agency reports') }), item('sources', 'Sources', 'winloss', 'dashboard')] },
    { key: 'settings', label: name('Settings'), items: [item('settings', 'Settings'), item('usage', 'Usage', 'settings'), item('plan', null)] },
  ],
  hubExtras: { projects: [item('insights', 'Prices')] },
};
const rights = { ...base, manager: true, team: true };

test('the bar is the server bar, Search in the centre', () => {
  expect(isFolded(manager)).toBe(true);
  const p = tabPlan(manager, rights);
  expect(p.tabs.map((x) => x.key)).toEqual(['Team', 'Leads', 'Search', 'Dashboard', 'More']);
  expect(p.tabs.filter((x) => x.fab).map((x) => x.key)).toEqual(['Search']);
  expect(p.initial).toBe('Search');
});

test('a broker gets Calendar on the bar instead of Map', () => {
  const nav = { ...manager, role: 'broker', tabs: [tab('leads', 'Leads'), tab('units', 'Units'), tab('search', 'Search', { fab: true }), tab('calendar', 'Calendar'), tab('more', 'More')] };
  expect(tabPlan(nav, base).tabs.map((x) => x.key)).toEqual(['Leads', 'Units', 'Search', 'Calendar', 'More']);
  expect(menuRows(nav, base)!.map((r) => r.id)).not.toContain('calendar');
});

test('More has one row per family: nothing from the bar, the bell or another page, and website-only pages left out', () => {
  const rows = menuRows(manager, rights)!;
  expect(rows.map((r) => r.id)).toEqual(['calendar', 'requests', 'units', 'confirm', 'waimport', 'projects', 'winloss', 'settings']);
  expect(rows.find((r) => r.id === 'winloss')!.label.en).toBe('Agency reports');
  expect(rows.find((r) => r.id === 'requests')!.tabs.map((r) => r.id)).toEqual(['searches']);
  expect(menuRows(manager, { ...rights, addUnits: false })!.map((r) => r.id)).not.toContain('waimport');
});

test('every page the app can open is on the bar, in More, behind the bell or a tab of one of them', () => {
  const shown = new Set(menuRows(manager, rights)!.map((r) => r.family));
  for (const key of ['leads', 'team', 'search', 'dashboard']) shown.add(key);
  for (const i of manager.groups.flatMap((g) => g.items)) {
    if (!i.app || i.key === 'add' || i.inside === 'bell') continue;
    expect([i.key, shown.has(i.family!)]).toEqual([i.key, true]);
  }
});

test("a family's tabs: its pages, then the server's extras", () => {
  expect(familyRows(manager, rights, 'leads').map((r) => r.id)).toEqual(['leads', 'pipeline', 'portal']);
  expect(familyRows(manager, rights, 'dashboard').map((r) => r.id)).toEqual(['dashboard', 'winloss', 'sources']);
  expect(familyRows(manager, rights, 'projects').map((r) => r.id)).toEqual(['projects', 'library', 'insights']);
  expect(familyRows(manager, rights, 'units').map((r) => r.id)).toEqual(['units']);
});

test('an older server keeps the grouped menu', () => {
  const old: Nav = { ...manager, groups: manager.groups.map((g) => ({ ...g, items: g.items.map(({ inside: _i, family: _f, ...i }) => i) })) };
  expect(isFolded(old)).toBe(false);
  expect(menuRows(old, rights)).toBeNull();
  expect(familyRows(old, rights, 'leads')).toEqual([]);
});
