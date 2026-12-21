import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardScreen, PricesScreen, ReportScreen, WinLossScreen, reasonLabel } from '../src/screens/InsightsScreens';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('../src/api', () => ({ api: { dashboard: jest.fn(), pricePerM2: jest.fn(), winLoss: jest.fn(), report: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: undefined }), useNavigation: () => ({ goBack: jest.fn(), navigate: mockNavigate }) }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = async (ui: React.ReactElement) => await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => jest.clearAllMocks());

test('the dashboard shows the leaderboard with response time and open workload', async () => {
  m.dashboard.mockResolvedValue({
    days: 30,
    weekly: [2, 4, 1],
    sources: [],
    pipeline: { new: 2 },
    unassigned: 1,
    uncontacted: 0,
    overdue: 0,
    units: { active: 5, stale: 1 },
    deals: { n: 1, commission: 100, value: 5000000 },
    leads: 3,
    team: [{ id: 'b1', name: 'Sara' }],
    teamLeads: [{ id: 't1', name: 'Omar' }],
    board: [{ id: 'b1', name: 'Sara', leads: 3, contacted: 2, forward: 1, deals: 1, commission: 100, open: 4, responseMin: 18 }],
  });
  await wrap(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-tab-team'));
  await waitFor(() => expect(screen.getByTestId('board-b1')).toBeTruthy());
  expect(screen.getByTestId('dash-scope')).toBeTruthy();
  expect(screen.getByText(/^(open|مفتوح)$/)).toBeTruthy();
  expect(screen.getAllByText('4').length).toBeGreaterThan(0);
  expect(screen.getByText(/18 min|18 د/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('dash-tab-pipeline'));
  expect(screen.getByTestId('dash-weekly')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('dash-scope'));
  await fireEvent.press(await screen.findByTestId('dash-scope-opt-broker:b1'));
  await waitFor(() => expect(m.dashboard).toHaveBeenCalledWith(30, { broker: 'b1' }));
  await screen.findByTestId('dash-scope');
  await fireEvent.press(screen.getByTestId('dash-scope'));
  await fireEvent.press(await screen.findByTestId('dash-scope-opt-team:t1'));
  await waitFor(() => expect(m.dashboard).toHaveBeenCalledWith(30, { team: 't1' }));
});

test('formats response times across hours/days and handles empty board', async () => {
  m.dashboard.mockResolvedValue({
    days: 30,
    weekly: [],
    sources: [],
    pipeline: { new: 0 },
    unassigned: 0,
    uncontacted: 0,
    overdue: 0,
    units: { active: 0, stale: 0 },
    deals: { n: 0, commission: 0, value: 0 },
    leads: 0,
    board: [
      { id: 'b1', name: 'Hana', leads: 1, contacted: 1, forward: 0, deals: 0, commission: 0, open: 1, responseMin: 120 },
      { id: 'b2', name: 'Tarek', leads: 1, contacted: 1, forward: 0, deals: 0, commission: 0, open: 1, responseMin: 4320 },
      { id: 'b3', name: 'Nour', leads: 1, contacted: 0, forward: 0, deals: 0, commission: 0, open: 1, responseMin: null },
    ],
  });
  await wrap(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-tab-team'));
  await waitFor(() => expect(screen.getByTestId('board-b1')).toBeTruthy());
  expect(screen.getByText(/2 h|2 س/)).toBeTruthy();
  expect(screen.getByText(/3 d|3 يوم/)).toBeTruthy();

  m.dashboard.mockResolvedValueOnce({
    days: 30,
    weekly: [],
    sources: [],
    pipeline: { new: 0 },
    unassigned: 0,
    uncontacted: 0,
    overdue: 0,
    units: { active: 0, stale: 0 },
    deals: { n: 0, commission: 0, value: 0 },
    leads: 0,
    board: [],
  });
  await wrap(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-tab-team'));
  await waitFor(() => expect(screen.getByText(/No activity in this period|مفيش نشاط في الفترة دي/)).toBeTruthy());
});

test('prices show sale rows with the median', async () => {
  m.pricePerM2.mockResolvedValue({ minUnits: 5, items: [{ place: 'Mivida', listing_type: 'sale', units: 6, median: 60000, low: 50000, high: 70000 }] });
  wrap(<PricesScreen />);
  await waitFor(() => expect(screen.getByTestId('price-sale-Mivida')).toBeTruthy());
});

test('win and loss shows the summary', async () => {
  m.winLoss.mockResolvedValue({ days: 30, won: 3, lost: 1, rate: 75, reasons: [], brokers: [], sources: [] });
  wrap(<WinLossScreen />);
  await waitFor(() => expect(screen.getByTestId('wl-summary')).toBeTruthy());
});

test('a report is sent', async () => {
  m.report.mockResolvedValue({ ok: true, id: 9 });
  await wrap(<ReportScreen />);
  await fireEvent.changeText(screen.getByTestId('report-text'), 'it broke');
  await fireEvent.press(screen.getByTestId('report-send'));
  await waitFor(() => expect(m.report).toHaveBeenCalledWith('it broke', expect.objectContaining({ type: 'bug' })));
});

test('shows waitingOver1h KPI, disciplineSummary, updates sort chip, and handles legacy board fields', async () => {
  const dashPayload = {
    days: 30,
    weekly: [3, 5],
    sources: [],
    pipeline: { new: 2 },
    unassigned: 1,
    waitingOver1h: 2,
    uncontacted: 1,
    overdue: 1,
    units: { active: 4, stale: 0 },
    deals: { n: 2, commission: 200, value: 8000000 },
    leads: 4,
    disciplineSummary: { consistent: 1, lagging: 1, silent: 1, totalNoNextStep: 3, totalMissed: 2 },
    board: [
      { id: 'b1', name: 'Consistent Broker', active: true, telegramLinked: true, leads: 3, contacted: 3, forward: 2, deals: 1, commission: 100, open: 1, updates: 12, updates48h: 3, noNextStep: 0, missed: 0, discipline: 'consistent', responseMin: 10 },
      { id: 'b2', name: 'Silent Broker', active: true, telegramLinked: false, leads: 3, contacted: 0, forward: 0, deals: 0, commission: 0, open: 4, updates: 0, updates48h: 0, noNextStep: 3, missed: 2, discipline: 'silent', responseMin: null },
      { id: 'b3', name: 'Legacy Broker', leads: 1, contacted: 1, forward: 0, deals: 0, commission: 0 },
    ],
  };
  m.dashboard.mockResolvedValueOnce(dashPayload);
  await wrap(<DashboardScreen />);
  expect(await screen.findByTestId('kpi-waiting-over-1h')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('dash-tab-team'));
  await waitFor(() => expect(screen.getByTestId('board-b1')).toBeTruthy());
  expect(screen.getByTestId('dash-discipline-summary')).toBeTruthy();
  expect(screen.getByTestId('discipline-badge-b2')).toBeTruthy();
  expect(screen.getByTestId('board-b3')).toBeTruthy();
  expect(screen.getByText(/Telegram off|تيليجرام مش مربوط/)).toBeTruthy();

  m.dashboard.mockResolvedValueOnce(dashPayload);
  await wrap(<DashboardScreen ranking />);
  await waitFor(() => expect(screen.getByText(/Fewest updates|الأقل في التحديث/)).toBeTruthy());
  await fireEvent.press(screen.getByText(/Fewest updates|الأقل في التحديث/));
  expect(screen.getByText('Silent Broker')).toBeTruthy();
  expect(screen.queryByText('Legacy Broker')).toBeNull();
});

test('dashboard KPIs drill into preserved broker/team queues, agency-wide unassigned under scope, and render weeklyRanges', async () => {
  m.dashboard.mockResolvedValue({
    days: 30,
    weekly: [2, 4],
    weeklyRanges: [
      { from: '2026-11-02', to: '2026-11-09', label: '11/02–11/09' },
      { from: '2026-11-09', to: '2026-11-16', label: '11/09–11/16' },
    ],
    sources: [],
    pipeline: { new: 2 },
    unassigned: 3,
    unassignedScope: 'agency',
    waitingOver1h: 2,
    uncontacted: 4,
    overdue: 1,
    units: { active: 5, stale: 0 },
    deals: { n: 1, commission: 100, value: 5000000 },
    leads: 6,
    team: [{ id: 'b1', name: 'Sara' }],
    teamLeads: [{ id: 't1', name: 'Omar' }],
    board: [{ id: 'b1', name: 'Sara', leads: 3, contacted: 2, forward: 1, deals: 1, commission: 100, open: 4, updates: 5 }],
  });

  await wrap(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-tab-pipeline'));
  await waitFor(() => expect(screen.getByTestId('dash-weekly')).toBeTruthy());
  expect(screen.getByText('11/02–11/09')).toBeTruthy();
  expect(screen.queryByText('Week 1')).toBeNull();

  await fireEvent.press(screen.getByTestId('dash-scope'));
  await fireEvent.press(await screen.findByTestId('dash-scope-opt-broker:b1'));
  await waitFor(() => expect(m.dashboard).toHaveBeenCalledWith(30, { broker: 'b1' }));

  await fireEvent.press(await screen.findByTestId('dash-tab-overview'));
  // Check the loaded, broker-scoped Overview so a loading or Pipeline view cannot satisfy this assertion.
  expect(screen.queryByTestId('kpi-unassigned')).toBeNull();

  await fireEvent.press(screen.getByTestId('kpi-waiting-over-1h'));
  expect(mockNavigate).toHaveBeenLastCalledWith('LeadsList', { queue: 'waiting-over-1h', broker: 'b1' });

  await fireEvent.press(screen.getByTestId('kpi-uncontacted'));
  expect(mockNavigate).toHaveBeenLastCalledWith('LeadsList', { queue: 'uncontacted', broker: 'b1' });

  await fireEvent.press(screen.getByTestId('kpi-overdue'));
  expect(mockNavigate).toHaveBeenLastCalledWith('LeadsList', { tab: 'overdue_calls', broker: 'b1' });

  await fireEvent.press(screen.getByTestId('dash-scope'));
  await fireEvent.press(await screen.findByTestId('dash-scope-opt-team:t1'));
  await waitFor(() => expect(m.dashboard).toHaveBeenCalledWith(30, { team: 't1' }));
  await fireEvent.press(await screen.findByTestId('kpi-waiting-over-1h'));
  expect(mockNavigate).toHaveBeenLastCalledWith('LeadsList', { queue: 'waiting-over-1h', team: 't1' });
});

test('the ranking shows each broker\'s deal count and EGP value', async () => {
  m.dashboard.mockResolvedValueOnce({
    days: 30,
    weekly: [],
    sources: [],
    pipeline: {},
    unassigned: 0,
    uncontacted: 0,
    overdue: 0,
    units: { active: 0, stale: 0 },
    deals: { n: 3, commission: 300, value: 9000000 },
    leads: 0,
    board: [
      { id: 'b1', name: 'Sara', leads: 0, contacted: 0, forward: 0, deals: 2, value: 8000000, commission: 200 },
      { id: 'b2', name: 'Nour', leads: 0, contacted: 0, forward: 0, deals: 1, value: 1000000, commission: 100 },
    ],
  });
  await wrap(<DashboardScreen ranking />);
  await waitFor(() => expect(screen.getByText('Sara')).toBeTruthy());
  expect(screen.getByText(/‪?2‬? · ‪?8,000,000/)).toBeTruthy();
  expect(screen.getByText(/‪?1‬? · ‪?1,000,000/)).toBeTruthy();
});

test('period taps carry the period, discipline tiles filter the leaderboard in place, and the legend explains the marks', async () => {
  const window = { from: '2026-11-08T10:15:00Z', to: '2026-12-08T10:15:00Z' };
  m.dashboard.mockResolvedValue({
    window,
    days: 30, weekly: [], sources: [], pipeline: { new: 1 }, unassigned: 0, uncontacted: 0, overdue: 0,
    units: { active: 1, stale: 0 }, deals: { n: 1, commission: 100, value: 5000 }, leads: 2,
    disciplineSummary: { consistent: 1, lagging: 0, silent: 1, totalNoNextStep: 0, totalMissed: 0 },
    board: [
      { id: 'b1', name: 'Good Broker', active: true, telegramLinked: true, leads: 1, contacted: 1, forward: 1, deals: 1, commission: 100, open: 1, updates: 9, discipline: 'consistent', responseMin: 5 },
      { id: 'b2', name: 'Quiet Broker', active: true, telegramLinked: false, leads: 1, contacted: 0, forward: 0, deals: 0, commission: 0, open: 4, updates: 0, discipline: 'silent', responseMin: null },
    ],
  });
  await wrap(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-tab-team'));
  await waitFor(() => expect(screen.getByTestId('board-b1')).toBeTruthy());

  await fireEvent.press(screen.getByTestId('dash-tab-overview'));
  await fireEvent.press(screen.getByTestId('kpi-leads'));
  expect(mockNavigate).toHaveBeenLastCalledWith('LeadsList', { tab: 'all', period: { days: 'custom', ...window } });
  await fireEvent.press(screen.getByTestId('kpi-deals'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Deals', { ...window, closedOnly: true });

  await fireEvent.press(screen.getByTestId('dash-tab-team'));
  await fireEvent.press(screen.getByTestId('disc-silent'));
  expect(mockNavigate).not.toHaveBeenLastCalledWith('Team');
  await waitFor(() => expect(screen.queryByTestId('board-b1')).toBeNull());
  expect(screen.getByTestId('board-b2')).toBeTruthy();

  expect(screen.queryByText(/no update in the last 48 hours|ما حدّثش ولا واحد/)).toBeNull();
  await fireEvent.press(screen.getByTestId('board-legend-toggle'));
  expect(screen.getByText(/no update in the last 48 hours|ما حدّثش ولا واحد/)).toBeTruthy();
});

test('a broker scope opens that broker deals; a team scope opens no deals list', async () => {
  m.dashboard.mockResolvedValue({
    days: 30, weekly: [], sources: [], pipeline: { new: 0 }, unassigned: 0, uncontacted: 0, overdue: 0,
    units: { active: 5, stale: 0 }, deals: { n: 3, commission: 50000, value: 1000 }, leads: 1,
    team: [{ id: 'b1', name: 'Sara' }], teamLeads: [{ id: 't1', name: 'Omar' }], board: [],
  });
  await wrap(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-scope'));
  await fireEvent.press(await screen.findByTestId('dash-scope-opt-broker:b1'));
  await waitFor(() => expect(m.dashboard).toHaveBeenCalledWith(30, { broker: 'b1' }));
  await fireEvent.press(await screen.findByTestId('kpi-deals'));
  expect(mockNavigate).toHaveBeenCalledWith('Deals', expect.objectContaining({ brokerId: 'b1', brokerRole: 'closer' }));
  await fireEvent.press(screen.getByTestId('dash-scope'));
  await fireEvent.press(await screen.findByTestId('dash-scope-opt-team:t1'));
  await waitFor(() => expect(m.dashboard).toHaveBeenCalledWith(30, { team: 't1' }));
  mockNavigate.mockClear();
  await fireEvent.press(await screen.findByTestId('kpi-deals'));
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('win/loss reason codes are shown in the broker language', () => {
  expect(reasonLabel('ar', 'not_serious')).toBe('مش جاد');
  expect(reasonLabel('en', 'not_serious')).toBe('Not serious');
  expect(reasonLabel('en', 'new_code')).toBe('new code');
});

test('top cards show the change against the period before, as on the website, and sources show as bars', async () => {
  m.dashboard.mockResolvedValue({
    days: 30, weekly: [1], sources: [{ source: 'facebook', n: 6 }, { source: '-', n: 2 }], pipeline: { new: 1 }, unassigned: 0, uncontacted: 0, overdue: 0,
    units: { active: 1, stale: 0 }, deals: { n: 2, commission: 300, value: 1000 }, leads: 12,
    previous: { leads: 10, deals: 0, commission: 400 }, board: [],
  });
  await wrap(<DashboardScreen />);
  expect((await screen.findByTestId('kpi-leads-change')).props.children).toMatch(/↑.*20%.*(30)/);
  expect(screen.getByTestId('kpi-deals-change').props.children).toMatch(/^(New activity|نشاط جديد)$/); // nothing before: new activity label
  expect(screen.getByTestId('kpi-commission-change').props.children).toMatch(/↓.*25%/);
  expect(screen.getByTestId('top-sources')).toBeTruthy();
  expect(screen.getByText(/^(No source|من غير مصدر)$/)).toBeTruthy();
});

test('smart attention shows top 3 insights, expands to all, and navigates on tap', async () => {
  const mk = (id: string, severity: 'critical' | 'warning' | 'opportunity', title: string) => ({
    id,
    category: 'risk' as const,
    severity,
    priority: 100,
    count: 2,
    title,
    detail: 'Detail',
    actionLabel: 'Open',
    action: { href: `/app/leads?tab=${id}`, screen: 'LeadsList', params: { tab: id } },
  });
  const items = [
    mk('overdue_viewings', 'critical', 'Insight 1'),
    mk('overdue_calls', 'critical', 'Insight 2'),
    mk('no_next_step', 'warning', 'Insight 3'),
    mk('hot_clients', 'opportunity', 'Insight 4'),
  ];
  m.dashboard.mockResolvedValue({
    days: 30, weekly: [], sources: [], pipeline: {}, unassigned: 0, uncontacted: 0, overdue: 0,
    units: { active: 0, stale: 0 }, deals: { n: 0, commission: 0, value: 0 }, leads: 0, board: [],
    smartAttention: { scope: 'agency', allClear: false, total: 4, top: items.slice(0, 3), items },
  });
  await wrap(<DashboardScreen />);
  expect(await screen.findByTestId('smart-attention')).toBeTruthy();
  expect(screen.getByText('Insight 1')).toBeTruthy();
  expect(screen.queryByText('Insight 4')).toBeNull();
  await fireEvent.press(screen.getByTestId('smart-attention-toggle'));
  expect(screen.getByText('Insight 4')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('smart-insight-overdue_viewings'));
  expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { tab: 'overdue_viewings' });
});
