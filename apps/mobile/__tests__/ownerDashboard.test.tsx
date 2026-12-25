import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError, type OwnerAgencyInsight, type OwnerKpi, type OwnerProblem } from '@wehdathub/shared';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { errorText } from '../src/errors';
import { confirmIdentity } from '../src/lock';
import { kpiText, reasonText } from '../src/ownerDash';
import { ownerStrings } from '../src/ownerDashText';
import { OwnerAnnounceScreen, OwnerNewAgencyScreen } from '../src/screens/owner/ActionScreens';
import { OwnerAgenciesScreen } from '../src/screens/owner/AgenciesScreen';
import { OwnerAgencyScreen } from '../src/screens/owner/AgencyScreen';
import { OwnerDeletionsScreen } from '../src/screens/owner/DeletionsScreen';
import { OwnerGrowthScreen } from '../src/screens/owner/GrowthScreen';
import { OwnerMoneyScreen } from '../src/screens/owner/MoneyScreen';
import { OwnerProblemsScreen } from '../src/screens/owner/ProblemsScreen';
import { OwnerQualityScreen } from '../src/screens/owner/QualityScreen';
import { OwnerSettingsScreen } from '../src/screens/owner/SettingsScreen';
import { OwnerTodayScreen } from '../src/screens/owner/TodayScreen';
import { useToastStore } from '../src/components/Toast';

let mockOwner = true;
let mockParams: unknown;
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => { const nav = { navigate: (...a: unknown[]) => mockNavigate(...a) }; return { useNavigation: () => nav, useRoute: () => ({ params: mockParams }) }; });
jest.mock('../src/rights', () => ({ useRightsState: () => ({ ready: true, platformOwner: mockOwner }) }));
jest.mock('../src/lock', () => ({ confirmIdentity: jest.fn() }));
jest.mock('../src/api', () => ({ api: Object.fromEntries(['platformToday', 'platformAgencies', 'platformAgencyInsight', 'platformMoney', 'platformGrowth', 'platformQuality', 'platformProblems', 'platformProblemState', 'platformSettings', 'platformTargets', 'platformAgencyTest', 'platformAgencySource', 'platformAgencyPlan', 'platformAgencyExtend', 'platformDeletions', 'platformDeletionDone', 'platformAgency', 'platformConfirmPayment', 'platformCancelPayment', 'platformRejectPayment', 'platformApprovals', 'platformDecide', 'platformSignup', 'platformPaymentChannels', 'platformAnnounce', 'platformNewAgency', 'ownerAlerts'].map((k) => [k, jest.fn()])) }));
const m = api as unknown as Record<string, jest.Mock>;
const identity = confirmIdentity as jest.Mock;

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>{ui}</QueryClientProvider>);
const press = async (id: string) => { await fireEvent.press(await screen.findByTestId(id)); };

const kpi = (o: Partial<OwnerKpi>): OwnerKpi => ({ id: 'paying', value: 12, unit: 'count', prev: 10, target: null, tone: 'good', extra: {}, open: { screen: 'agencies', filter: 'paying' }, ...o });
const problem = (o: Partial<OwnerProblem> = {}): OwnerProblem => ({ key: 'e:f1', kind: 'error', title: 'Cannot save the unit', source: 'app', where: 'UnitForm', n: 9, people: 3, agencies: [{ id: 'a1', name: 'Delta' }], firstAt: '2026-12-20T08:00:00Z', lastAt: '2026-12-23T08:00:00Z', state: 'open', cameBack: false, isTest: false, lastId: '7', stack: 'Error: x', versions: ['1.4.0'], reporter: null, ...o });
const agency = (o: Partial<OwnerAgencyInsight> = {}): OwnerAgencyInsight => ({
  id: 'a1', name: 'Delta', plan: 'team', source: 'paid', until: '2027-02-10T21:59:59.000Z', monthlyEgp: 900, brokers: 5, activeWeek: 3, units: 40, leads30: 12, lastSeen: '2026-12-23T08:00:00Z',
  health: 'risk', reasons: [{ id: 'plan_ending', days: 2 }], isTest: false, suspended: false, signupSource: null,
  people: [{ id: 'p1', name: 'Mona', role: 'owner', lastActive: null }], actions: [{ id: 'add_unit', week: 4, prevWeek: 9 }], days: [{ day: '2026-12-22', n: 1 }, { day: '2026-12-23', n: 4 }],
  errors: [], aiEgp30: 50, paidEgp30: 900, paidEgpAll: 2700, payments: [], pending: [], contact: { name: 'Mona', phone: '201001234567' }, ...o,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockOwner = true;
  mockParams = undefined;
  identity.mockResolvedValue(true);
  useAuth.setState({ status: 'signedIn', broker: { id: 'b', name: 'Sara', role: 'broker', lang: 'en' } as never });
  useToastStore.setState({ text: null });
});

describe('Today', () => {
  const today = {
    asOf: '2026-12-24T08:00:00Z', trend: [{ month: '2026-11', collected: 100, monthly: 200 }, { month: '2026-12', collected: 150, monthly: 250 }],
    kpis: [kpi({}), kpi({ id: 'at_risk', value: 3, prev: 1, target: 2, tone: 'bad', open: { screen: 'agencies', filter: 'risk' } })],
    needs: [{ id: 'payments', count: 2, target: { screen: 'money' } }, { id: 'places', count: 4, target: { screen: 'web', path: '/app/places' } }, { id: 'brand_new', count: 1, target: { screen: 'problems', filter: 'error' } }],
  };

  test('a tile says label, value, change, target and state, and opens its own filter', async () => {
    m.platformToday.mockResolvedValue(today);
    await wrap(<OwnerTodayScreen />);
    expect((await screen.findByTestId('kpi-at_risk')).props.accessibilityLabel).toBe('Agencies at risk: 3, up 2 from the period before, Target 2, Needs attention');
    await press('kpi-at_risk');
    expect(mockNavigate).toHaveBeenLastCalledWith('Tabs', { screen: 'OwnerAgencies', params: { filter: 'risk', at: expect.any(Number) } }, { pop: true });
  });

  test('a need opens the app page, or the website when only the website handles it; an unknown one still shows', async () => {
    m.platformToday.mockResolvedValue(today);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    await wrap(<OwnerTodayScreen />);
    await press('need-payments');
    expect(mockNavigate).toHaveBeenLastCalledWith('Tabs', expect.objectContaining({ screen: 'OwnerMoney' }), { pop: true });
    await press('need-places');
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https?:\/\/[^/]+\/app\/places$/));
    expect(screen.getByText('brand new')).toBeTruthy();
  });

  test('account deletions open their own page', async () => {
    m.platformToday.mockResolvedValue({ ...today, needs: [{ id: 'deletions', count: 1, target: { screen: 'web', path: '/app/owner?tab=more&section=deletions' } }] });
    await wrap(<OwnerTodayScreen />);
    expect(await screen.findByText('Account deletions')).toBeTruthy();
    await press('need-deletions');
    expect(mockNavigate).toHaveBeenLastCalledWith('OwnerDeletions', undefined);
  });

  test('an older server gives an error with a retry, which then loads', async () => {
    m.platformToday.mockRejectedValueOnce(new ApiClientError(404, 'not_found')).mockResolvedValue(today);
    await wrap(<OwnerTodayScreen />);
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByTestId('kpi-paying')).toBeTruthy();
  });

  test('someone who is not the platform owner gets no numbers and no request', async () => {
    mockOwner = false;
    await wrap(<OwnerTodayScreen />);
    expect(screen.getByTestId('owner-only')).toBeTruthy();
    expect(m.platformToday).not.toHaveBeenCalled();
  });
});

test('figures: money change in percent, trials as counts until there are ten, no number yet', () => {
  expect(kpiText(kpi({ id: 'monthly_revenue', unit: 'egp', value: 12000, prev: 10000, extra: { collected: 8000 } }), 'en')).toMatchObject({ value: '12,000', change: expect.stringContaining('20%'), note: 'Collected 8,000' });
  expect(kpiText(kpi({ id: 'trial_paid', value: 2, prev: null, target: 30, tone: 'neutral', extra: { trials: 6, paid: 2 } }), 'en')).toMatchObject({ value: '2 of 6', change: null, note: 'Target 30%' });
  expect(kpiText(kpi({ id: 'trial_paid', unit: 'pct', value: 25, prev: 20, extra: { trials: 20, paid: 5 } }), 'en')).toMatchObject({ value: '25%', change: '▲ 5 pts from last month', note: '5 of 20' });
  expect(kpiText(kpi({ id: 'uptime', unit: 'pct', value: null, prev: null, tone: 'neutral', extra: { downMinutes: null } }), 'ar')).toMatchObject({ value: '—', note: ownerStrings.ar.noData });
});

test('reasons carry their numbers', () => {
  expect(reasonText('en', { id: 'quiet', days: null })).toBe('Nobody has used the app yet');
  expect(reasonText('ar', { id: 'quiet', days: 9 })).toBe('محدش استخدم التطبيق بقاله 9 أيام');
  expect(reasonText('en', { id: 'trial_ending', days: 0 })).toBe('Trial ends today, no payment yet');
  expect(reasonText('en', { id: 'lapsed', days: 3, was: 'trial' })).toBe('Trial ended 3 days ago');
  expect(reasonText('en', { id: 'usage_drop', week: 4, prevWeek: 20 })).toBe('Use fell from 20 to 4 in a week');
  expect(reasonText('en', { id: 'something_new' })).toBe('something new');
});

describe('Agencies', () => {
  test('opens on the asked filter, searches by name, and opens an agency', async () => {
    mockParams = { filter: 'risk', at: 1 };
    m.platformAgencies.mockResolvedValue({ items: [agency()], counts: { all: 9, risk: 1 } });
    await wrap(<OwnerAgenciesScreen />);
    expect(await screen.findByText('Plan ends in 2 days, no renewal yet')).toBeTruthy();
    expect(m.platformAgencies).toHaveBeenLastCalledWith('risk', '', expect.anything());
    expect(screen.getByTestId('health-risk')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('agency-search'), 'del');
    await waitFor(() => expect(m.platformAgencies).toHaveBeenLastCalledWith('risk', 'del', expect.anything()));
    await press('agency-a1');
    expect(mockNavigate).toHaveBeenLastCalledWith('OwnerAgency', { id: 'a1', name: 'Delta' });
  });

  test('a filter this app does not know shows everything; an agency the server did not judge has no health mark', async () => {
    mockParams = { filter: 'later', at: 1 };
    m.platformAgencies.mockResolvedValue({ items: [agency({ health: 'none', reasons: [], isTest: true })], counts: {} });
    await wrap(<OwnerAgenciesScreen />);
    await screen.findByTestId('agency-a1');
    expect(m.platformAgencies).toHaveBeenLastCalledWith('all', '', expect.anything());
    expect(screen.queryByTestId(/^health-/)).toBeNull();
  });
});

describe('one agency', () => {
  beforeEach(() => { mockParams = { id: 'a1' }; m.platformAgencyInsight.mockResolvedValue({ insight: agency() }); });

  test('suspend asks, then checks the person, then sends once and refreshes', async () => {
    let finish = (_ok: boolean) => {};
    identity.mockImplementation(() => new Promise((r) => { finish = r; }));
    m.platformAgency.mockResolvedValue({ ok: true });
    await wrap(<OwnerAgencyScreen />);
    await press('agency-suspend');
    expect(identity).not.toHaveBeenCalled();
    // Two quick taps: one question, one request.
    const go = await screen.findByTestId('confirm-action-go');
    await act(async () => { fireEvent.press(go); fireEvent.press(go); });
    expect(identity).toHaveBeenCalledTimes(1);
    expect(m.platformAgency).not.toHaveBeenCalled();
    await act(async () => finish(true));
    await waitFor(() => expect(m.platformAgency).toHaveBeenCalledWith('a1', 'suspend'));
    expect(m.platformAgency).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(m.platformAgencyInsight).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(useToastStore.getState().text).toBe('The agency is suspended.'));
  });

  test('cancelling the sheet or failing the check sends nothing', async () => {
    await wrap(<OwnerAgencyScreen />);
    await press('agency-suspend');
    await press('confirm-action-cancel');
    expect(identity).not.toHaveBeenCalled();
    identity.mockResolvedValue(false);
    await press('agency-suspend');
    await press('confirm-action-go');
    await waitFor(() => expect(useToastStore.getState()).toMatchObject({ text: 'Not confirmed. Nothing was changed.', bad: true }));
    expect(m.platformAgency).not.toHaveBeenCalled();
  });

  test('resume needs the sheet only', async () => {
    m.platformAgencyInsight.mockResolvedValue({ insight: agency({ suspended: true, health: 'none' }) });
    m.platformAgency.mockResolvedValue({ ok: true });
    await wrap(<OwnerAgencyScreen />);
    await press('agency-resume');
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformAgency).toHaveBeenCalledWith('a1', 'resume'));
    expect(identity).not.toHaveBeenCalled();
  });

  test('a plan change keeps the paid end day, and is confirmed and checked', async () => {
    m.platformAgencyPlan.mockResolvedValue({ ok: true });
    await wrap(<OwnerAgencyScreen />);
    await press('agency-plan');
    await fireEvent.press(await screen.findByText('Office'));
    await press('plan-review');
    expect(await screen.findByText('It becomes Office, Same end day (10 Feb 2027).')).toBeTruthy();
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformAgencyPlan).toHaveBeenCalledWith('a1', { plan: 'office', until: '2027-02-10' }));
    expect(identity).toHaveBeenCalledTimes(1);
  });

  test('a change that cuts paid time asks again before it is sent with shorten', async () => {
    m.platformAgencyPlan.mockRejectedValueOnce(new ApiClientError(422, 'shortens_paid_time')).mockResolvedValue({ ok: true });
    await wrap(<OwnerAgencyScreen />);
    await press('agency-plan');
    await fireEvent.press(await screen.findByText('1 month from today'));
    await press('plan-review');
    await screen.findByText('It becomes Team, 1 month from today.');
    await press('confirm-action-go');
    expect(await screen.findByText('Shorten the time of "Delta"?')).toBeTruthy();
    expect(m.platformAgencyPlan).toHaveBeenCalledTimes(1);
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformAgencyPlan).toHaveBeenLastCalledWith('a1', { plan: 'team', months: 1, shorten: true }));
    await waitFor(() => expect(useToastStore.getState().text).toBe('The plan is changed.'));
  });

  test('extend records the amount or a gift, and refuses an empty amount', async () => {
    m.platformAgencyExtend.mockResolvedValue({ ok: true, paidUntil: '2027-05-10T10:00:00Z', payment: {} });
    await wrap(<OwnerAgencyScreen />);
    await press('agency-extend');
    await fireEvent.changeText(await screen.findByTestId('extend-months'), '3');
    await press('extend-review');
    expect(useToastStore.getState()).toMatchObject({ text: 'Enter the amount received, in whole pounds.', bad: true });
    await fireEvent.changeText(screen.getByTestId('extend-amount'), '1,797');
    await press('extend-review');
    expect(await screen.findByText('Adds 3 months and records 1,797 EGP as a confirmed payment.')).toBeTruthy();
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformAgencyExtend).toHaveBeenLastCalledWith('a1', { months: 3, amount: 1797 }));
    await waitFor(() => expect(useToastStore.getState().text).toBe('The subscription now runs until 10 May 2027.'));
    await press('agency-extend');
    await fireEvent.press(await screen.findByText('Gift'));
    await press('extend-review');
    await screen.findByText('Adds 3 months as a gift, never counted as revenue.');
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformAgencyExtend).toHaveBeenLastCalledWith('a1', { months: 3, gift: true }));
  });

  test('test switch, source, and WhatsApp to the owner', async () => {
    m.platformAgencyTest.mockResolvedValue({ ok: true });
    m.platformAgencySource.mockResolvedValue({ ok: true });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    await wrap(<OwnerAgencyScreen />);
    await fireEvent(await screen.findByTestId('agency-test'), 'valueChange', true);
    await waitFor(() => expect(m.platformAgencyTest).toHaveBeenCalledWith('a1', true));
    await fireEvent.press(await screen.findByText('Facebook'));
    await waitFor(() => expect(m.platformAgencySource).toHaveBeenCalledWith('a1', 'facebook'));
    await press('agency-whatsapp');
    expect(open).toHaveBeenLastCalledWith('https://wa.me/201001234567');
  });
});

describe('Money', () => {
  const move = (egp: number, name?: string) => ({ egp, items: name ? [{ id: `id-${name}`, name, egp }] : [] });
  const money = {
    month: '2026-12', collected: 5000, monthly: 9000, movement: { start: 8000, new: move(1500, 'Nile'), upgraded: move(0), downgraded: move(0), lost: move(500, 'Cairo'), end: 9000 }, aiEgp: 700, fixedEgp: 5000, profit: -700,
    byPlan: [{ id: 'team', name: { ar: 'فريق', en: 'Team' }, count: 10, egp: 9000 }], costs: [], trend: [],
    pending: [{ id: '31', agencyId: 'a1', agencyName: 'Delta', kind: 'plan', plan: 'team', months: 3, amountEgp: 2700, reference: 'REF9', at: '2026-12-23T08:00:00Z' }],
  };
  beforeEach(() => m.platformMoney.mockResolvedValue(money));

  test('confirming a payment is checked first; cancelling a request is not', async () => {
    m.platformConfirmPayment.mockResolvedValue({ ok: true });
    m.platformCancelPayment.mockResolvedValue({ ok: true });
    await wrap(<OwnerMoneyScreen />);
    expect(await screen.findByText(/Plan · Team · 3 months · Reference REF9/)).toBeTruthy();
    await press('pay-confirm-31');
    await press('ask-review'); // the amount that arrived, prefilled with the amount asked
    await waitFor(() => expect(screen.getByTestId('confirm-action-go')).toBeTruthy());
    expect(m.platformConfirmPayment).not.toHaveBeenCalled();
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformConfirmPayment).toHaveBeenCalledWith('31', expect.any(Number), false));
    expect(identity).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(m.platformMoney).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(useToastStore.getState().text).toBe('Payment confirmed.'));
    await press('pay-cancel-31');
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformCancelPayment).toHaveBeenCalledWith('31'));
    expect(identity).toHaveBeenCalledTimes(1);
  });

  test('rejecting asks for a reason, then asks again', async () => {
    m.platformRejectPayment.mockResolvedValue({ ok: true });
    await wrap(<OwnerMoneyScreen />);
    await press('pay-reject-31');
    await fireEvent.changeText(screen.getByTestId('ask-value'), 'Nothing arrived');
    await press('ask-review');
    await waitFor(() => expect(screen.getByTestId('confirm-action-go')).toBeTruthy());
    await press('confirm-action-go');
    await waitFor(() => expect(m.platformRejectPayment).toHaveBeenCalledWith('31', 'Nothing arrived'));
  });

  test('a move opens to the agencies behind it, what went down with a minus', async () => {
    await wrap(<OwnerMoneyScreen />);
    await press('move-lost');
    const row = await screen.findByTestId('move-lost-id-Cairo');
    expect(within(row).getByText(/-500/)).toBeTruthy();
    await fireEvent.press(row);
    expect(mockNavigate).toHaveBeenLastCalledWith('OwnerAgency', { id: 'id-Cairo', name: 'Cairo' });
    expect(screen.getByText('Team')).toBeTruthy();
  });
});

describe('Problems', () => {
  test('fixed, ignored and opened again', async () => {
    m.platformProblemState.mockResolvedValue({ ok: true });
    m.platformProblems.mockImplementation(async (state: string) => ({ items: [state === 'open' ? problem({ cameBack: true }) : problem({ key: 'e:f2', state: 'fixed' })], counts: { errors: 1, reports: 2 } }));
    await wrap(<OwnerProblemsScreen />);
    expect(await screen.findByText('3 people · 9 times')).toBeTruthy();
    expect(screen.getByText('Came back')).toBeTruthy();
    await press('problem-fixed-e:f1');
    await waitFor(() => expect(m.platformProblemState).toHaveBeenLastCalledWith('e:f1', 'fixed'));
    await waitFor(() => expect(m.platformProblems).toHaveBeenCalledTimes(2));
    await press('problem-ignored-e:f1');
    await waitFor(() => expect(m.platformProblemState).toHaveBeenLastCalledWith('e:f1', 'ignored'));
    await fireEvent.press(screen.getByText('Closed'));
    await press('problem-open-e:f2');
    await waitFor(() => expect(m.platformProblemState).toHaveBeenLastCalledWith('e:f2', 'open'));
    expect(m.platformProblems).toHaveBeenLastCalledWith('closed', 'error', expect.anything());
  });

  test.each(['report', 'reports'])('"%s" opens the reports, with who sent them and an empty list in words', async (filter) => {
    mockParams = { filter, at: 1 };
    m.platformProblems.mockResolvedValueOnce({ items: [problem({ key: 'r:5', kind: 'report', reporter: { name: 'Ali', agency: 'Delta' }, stack: null, where: null, versions: [] })], counts: { errors: 0, reports: 1 } }).mockResolvedValue({ items: [], counts: { errors: 0, reports: 0 } });
    m.platformProblemState.mockResolvedValue({ ok: true });
    await wrap(<OwnerProblemsScreen />);
    expect(await screen.findByText('Ali from Delta')).toBeTruthy();
    expect(m.platformProblems).toHaveBeenCalledWith('open', 'report', expect.anything());
    await press('problem-fixed-r:5');
    expect(await screen.findByText('No open problems. All good.')).toBeTruthy();
  });
});

test('Growth shows counts, and what is not reached yet is not a zero', async () => {
  m.platformGrowth.mockResolvedValue({ funnel: [{ id: 'started', n: 20 }, { id: 'paid', n: 3 }], staying: [{ month: '2026-11', size: 4, m1: 3, m2: null, m3: null }], sources: [{ id: 'unknown', signups: 5, paid: 1 }], lost: [{ id: 'a9', name: 'Old', month: '2026-10', egp: 900, lastSeen: null }] });
  await wrap(<OwnerGrowthScreen />);
  expect(await screen.findByText('Nov 2026 (4)')).toBeTruthy();
  expect(screen.getByText('After 1 month: 3')).toBeTruthy();
  expect(screen.getByText('5 signed up · 1 paid')).toBeTruthy();
});

test('Quality hides the crash link when there is none and leads to the reports', async () => {
  m.platformQuality.mockResolvedValue({ slowScreens: [{ screen: 'Unit', channel: 'app', p50: 420, p95: 2600, n: 40 }], notifications: { sent: 10, failed: 1, stuck: 0 }, searches: { total: 50, zero: 4 }, versions: [{ platform: 'android', version: '1.4.0', people: 8 }], features: [{ id: 'add_unit', people: 4, uses: 11 }], peopleTrend: [], reports: { open: 2, oldestAt: null }, crashUrl: null });
  await wrap(<OwnerQualityScreen />);
  expect(await screen.findByText('Usual 0.4 s · slow 2.6 s · 40 times')).toBeTruthy();
  expect(screen.queryByTestId('quality-crashes')).toBeNull();
  await press('quality-reports');
  expect(mockNavigate).toHaveBeenLastCalledWith('Tabs', { screen: 'OwnerProblems', params: { filter: 'report', at: expect.any(Number) } }, { pop: true });
});

test('Settings sends only the targets that changed, empties one with null, and refuses what is not a number', async () => {
  m.platformSettings.mockResolvedValue({ signupOpen: true, paymentChannels: { sms: true, telegram: false }, targets: { paying: 20, uptime: 99 } });
  m.platformTargets.mockResolvedValue({ ok: true, targets: {} });
  m.platformPaymentChannels.mockResolvedValue({ ok: true });
  m.ownerAlerts.mockRejectedValue(new ApiClientError(404, 'not_found'));
  await wrap(<OwnerSettingsScreen />);
  await fireEvent.changeText(await screen.findByTestId('target-uptime'), '120');
  await press('targets-save');
  expect(m.platformTargets).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('target-uptime'), '');
  await fireEvent.changeText(screen.getByTestId('target-monthly_revenue'), '50,000');
  await press('targets-save');
  await waitFor(() => expect(m.platformTargets).toHaveBeenCalledWith({ uptime: null, monthly_revenue: 50000 }));
  await fireEvent(screen.getByTestId('setting-telegram'), 'valueChange', true);
  await waitFor(() => expect(m.platformPaymentChannels).toHaveBeenCalledWith({ sms: true, telegram: true }));
});

test('an announcement asks before it goes out; a new agency gives its owner link', async () => {
  m.platformAnnounce.mockResolvedValue({ ok: true, sent: 7 });
  await wrap(<OwnerAnnounceScreen />);
  await press('announce-send');
  expect(screen.queryByTestId('confirm-action')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('announce-title'), 'Hello');
  await fireEvent.changeText(screen.getByTestId('announce-body'), 'News');
  await press('announce-send');
  expect(m.platformAnnounce).not.toHaveBeenCalled();
  await press('confirm-action-go');
  await waitFor(() => expect(m.platformAnnounce).toHaveBeenCalledWith('Hello', 'News'));
  await waitFor(() => expect(useToastStore.getState().text).toBe('Sent to 7 people.'));

  m.platformNewAgency.mockResolvedValue({ ok: true, url: 'https://x/i/1' });
  await wrap(<OwnerNewAgencyScreen />);
  await fireEvent.changeText(screen.getByTestId('new-agency-name'), 'Nile');
  await fireEvent.changeText(screen.getByTestId('new-agency-owner'), 'Ali');
  await fireEvent.changeText(screen.getByTestId('new-agency-phone'), '01001234567');
  await fireEvent.press(screen.getByText('14-day trial'));
  await press('new-agency-create');
  await waitFor(() => expect(m.platformNewAgency).toHaveBeenCalledWith(expect.objectContaining({ agency: 'Nile', ownerName: 'Ali', plan: 'trial' })));
  expect(await screen.findByText('https://x/i/1')).toBeTruthy();
});

test('a deletion is marked done after a confirmation; one with no code yet says to erase nothing', async () => {
  const row = { scope: 'account', source: 'app', role: 'broker', createdAt: '2026-12-20T08:00:00Z' };
  m.platformDeletions.mockResolvedValueOnce({ items: [{ ...row, id: 'd1', agency: 'Delta', person: 'Mona', confirmedAt: '2026-12-20T08:00:00Z', dueAt: '2027-01-19T08:00:00Z' }, { ...row, id: 'd2', scope: 'agency', agency: 'Nile', person: null, confirmedAt: null, dueAt: null }] }).mockResolvedValue({ items: [] });
  m.platformDeletionDone.mockResolvedValue({ ok: true });
  await wrap(<OwnerDeletionsScreen />);
  expect(await screen.findByText('Due 19 Jan 2027')).toBeTruthy();
  expect(screen.getByText('Waiting for its code: erase nothing')).toBeTruthy();
  await press('deletion-done-d1');
  expect(m.platformDeletionDone).not.toHaveBeenCalled();
  await press('confirm-action-go');
  await waitFor(() => expect(m.platformDeletionDone).toHaveBeenCalledWith('d1'));
  expect(await screen.findByText('No requests.')).toBeTruthy();
});

test('a plan smaller than the team says how many people have to go, in both languages', () => {
  const e = new ApiClientError(409, 'seats_over', null, { used: 4, limit: 1, remove: 3, message: 'server words' });
  expect(errorText(e, 'en')).toContain('Active users: 4, seats in the plan: 1');
  expect(errorText(e, 'ar')).toContain('يوقف 3');
});

test('every owner word is there in both languages with the same slots', () => {
  const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const [k, ar] of Object.entries(ownerStrings.ar)) {
    const en = (ownerStrings.en as Record<string, string>)[k];
    expect([k, slots(en)]).toEqual([k, slots(ar)]);
    expect(ar).toMatch(/[؀-ۿ]|^\{/);
    expect(ar).not.toMatch(/[٠-٩]/);
  }
});
