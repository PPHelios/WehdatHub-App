import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CommissionsScreen, DealsScreen, SourcesScreen } from '../src/screens/DealsScreens';
import { ReportsHubScreen } from '../src/screens/ReportsHubScreen';
import { api } from '../src/api';
import { monthPeriod } from '../src/components/FilterPicker';

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
let mockRouteParams: Record<string, unknown> = {};
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    dispatch: mockDispatch,
    addListener: () => () => undefined,
  }),
  useRoute: () => ({ params: mockRouteParams }),
}));
jest.mock('../src/api', () => ({ api: { dealFinanceDefaults: jest.fn().mockResolvedValue({ presets: {} }), me: jest.fn().mockResolvedValue({ rights: { manager: true, agencyOwner: true }, workspace: { tier: 'team', mode: 'team', members: 5, solo: false }, nav: null }), deals: jest.fn(), dealStatus: jest.fn(), commissions: jest.fn(), sources: jest.fn(), campaignReport: jest.fn(), campaigns: jest.fn(), dashboard: jest.fn().mockResolvedValue({ days: 30, weekly: [], sources: [], pipeline: {}, unassigned: 0, uncontacted: 0, overdue: 0, units: { active: 0, stale: 0 }, deals: { n: 0, commission: 0, value: 0 }, leads: 0, board: [] }), winLoss: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = async (ui: React.ReactElement) => await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = {};
});

test('deals list shows a deal', async () => {
  m.deals.mockResolvedValue({ items: [{ ref: 7, status: 'signed', client_name: 'Omar', unit_code: 'A-1', price: 5000000, version: 1 }], more: false, totals: [], statuses: ['signed', 'cancelled'] });
  await wrap(<DealsScreen />);
  await waitFor(() => expect(screen.getByTestId('deal-7')).toBeTruthy());
});

test('a rent deal offers the lease, prefilled from the deal', async () => {
  m.deals.mockResolvedValue({ items: [{ id: 'deal-8', ref: 8, status: 'signed', client_name: 'Omar', unit_code: 'R-1', deal_type: 'rent', lead_ref: 42, price: 20000, closed_at: '2026-11-10T10:00:00Z', version: 1 }], more: false, totals: [], statuses: ['signed'] });
  await wrap(<DealsScreen />);
  await waitFor(() => expect(screen.getByTestId('add-lease-8')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('add-lease-8'));
  expect(mockNavigate).toHaveBeenCalledWith('Unit', { code: 'R-1', lease: { dealId: 'deal-8', tenantName: 'L-0042', startDate: '2026-11-10', rent: '20000' } });
});

test('a status change sends the padded deal ref; cancelling and moving back ask first and send the yes', async () => {
  m.deals.mockResolvedValue({ items: [{ ref: 7, status: 'signed', client_name: 'Omar', unit_code: 'A-1', price: 5000000, version: 3, allowed: ['pending', 'signed', 'paid', 'cancelled'] }], more: false, totals: [], statuses: ['pending', 'signed', 'paid', 'cancelled'] });
  m.dealStatus.mockResolvedValue({ ok: true });
  await wrap(<DealsScreen />);
  await waitFor(() => expect(screen.getByTestId('deal-7')).toBeTruthy());
  await fireEvent.press(screen.getAllByText('اتحصّلت').at(-1)!);
  await waitFor(() => expect(m.dealStatus).toHaveBeenCalledWith('D-0007', 'paid', 3, { confirm: true }));
  m.dealStatus.mockClear();
  await fireEvent.press(screen.getAllByText('مستني').at(-1)!);
  expect(m.dealStatus).not.toHaveBeenCalled(); // moving back waits for the sheet
  await fireEvent.press(screen.getAllByText('مستني').at(-1)!); // the sheet's own button comes last
  await waitFor(() => expect(m.dealStatus).toHaveBeenCalledWith('D-0007', 'pending', 3, { confirm: true }));
});

test('counted-only shows the counted date, otherwise the closed date', async () => {
  const row = { ref: 9, status: 'paid', market: 'resale', client_name: 'Omar', closed_at: '2026-11-01T10:00:00Z', counted_at: '2026-11-20T10:00:00Z', version: 1 };
  mockRouteParams = { closedOnly: true };
  m.deals.mockResolvedValue({ items: [row], more: false, totals: [], statuses: ['signed', 'paid'] });
  await wrap(<DealsScreen />);
  await waitFor(() => expect(screen.getByTestId('deal-date-9')).toHaveTextContent('20 نوفمبر 2026'));
});

test('sources: this month by default; a tapped number opens the same source and window; no spend inputs', async () => {
  const since = '2026-10-31T22:00:00.000Z';
  const until = '2026-11-30T22:00:00.000Z';
  m.sources.mockResolvedValue({
    month: '2026-11-01', since, until,
    rows: [
      { source: 'facebook', leads: 4, deals: 1, commission: 1000 },
      { source: 'tiktok', leads: 0, deals: 0, commission: 0 },
    ],
    totals: { leads: 4, deals: 1, commission: 1000 },
  });
  await wrap(<SourcesScreen />);
  await waitFor(() => expect(screen.getByTestId('source-facebook')).toBeTruthy());
  expect(screen.getByTestId('sources-cohort-note')).toBeTruthy();
  expect(screen.queryByTestId('sources-save')).toBeNull();
  expect(m.sources).toHaveBeenCalledWith(monthPeriod(0));

  await fireEvent.press(screen.getByTestId('source-leads-facebook'));
  expect(mockNavigate).toHaveBeenLastCalledWith('LeadsList', { tab: 'all', source: 'facebook', period: { days: 'custom', from: since, to: until } });
  await fireEvent.press(screen.getByTestId('source-deals-facebook'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Deals', { from: since, to: until, closedOnly: true, source: 'facebook' });
  // The number under the tiles says what it is; a source with nothing has no card, only its name.
  expect(screen.getByText(/عمولة الشركة من الصفقات دي|Agency commission from these deals/)).toBeTruthy();
  expect(screen.getByTestId('sources-empty')).toBeTruthy();
  expect(screen.queryByTestId('source-leads-tiktok')).toBeNull();

  await fireEvent.press(screen.getByTestId('sources-period'));
  await fireEvent.press(screen.getByTestId('sources-period-last-month'));
  await waitFor(() => expect(m.sources).toHaveBeenLastCalledWith(monthPeriod(1)));
});

test('commissions show Claimable vs Overdue split and drill into developer', async () => {
  m.commissions.mockResolvedValue({
    kind: 'developers',
    period: 'All',
    items: [{ id: 'c1', unit_code: 'M-1', developer_name: 'Emaar', status: 'claimable', expected_amount: 50000 }],
    total: 1,
    totals: { count: 1, claimable: 50000, claimableCount: 1, overdue: 1, overdueAmount: 20000 },
    byDeveloper: [{ developerId: 'dev-1', developerName: 'Emaar', claimable: 50000, claimableCount: 1, claimed: 20000, paid: 0, outstanding: 70000, overdueCount: 1, overdueAmount: 20000 }],
    statuses: ['expected', 'claimable', 'claimed', 'partly_paid', 'paid'],
  });
  await wrap(<CommissionsScreen />);
  await fireEvent.press(await screen.findByText(/Developers|مطورين/));
  expect(await screen.findByTestId('comm-split-summary')).toBeTruthy();
  expect(screen.getByTestId('comm-claimable')).toBeTruthy();
  expect(screen.getByTestId('comm-overdue')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('comm-dev-dev-1'));
  await waitFor(() => expect(m.commissions).toHaveBeenCalledWith('developers', undefined, 0, { developer: 'dev-1', overdue: false, period: 'all' }));
});

test('deals paginates >20 items on scroll and resets to page 0 when status filter changes', async () => {
  const mkDeal = (ref: number) => ({ ref, status: 'signed', client_name: `Client ${ref}`, unit_code: `U-${ref}`, price: 3_000_000, version: 1 });
  m.deals
    .mockResolvedValueOnce({ items: Array.from({ length: 20 }, (_, i) => mkDeal(i + 1)), more: true, totals: [], statuses: ['signed', 'paid'] })
    .mockResolvedValueOnce({ items: [mkDeal(21)], more: false, totals: [], statuses: ['signed', 'paid'] })
    .mockResolvedValueOnce({ items: [mkDeal(99)], more: false, totals: [], statuses: ['signed', 'paid'] });

  await wrap(<DealsScreen />);
  await waitFor(() => expect(screen.getByTestId('deal-1')).toBeTruthy());
  expect(m.deals).toHaveBeenCalledWith(undefined, 0);

  await fireEvent(screen.getByTestId('deals-list'), 'endReached');
  await waitFor(() => expect(m.deals).toHaveBeenCalledWith(undefined, 1));
  expect(await screen.findByTestId('deal-21')).toBeTruthy();

  await fireEvent.press(screen.getAllByText(/اتوقّع|signed/)[0]);
  await waitFor(() => expect(m.deals).toHaveBeenCalledWith('signed', 0));
});

test('commissions paginates >20 developer items while preserving developer + overdue filters and resets on filter change', async () => {
  const mkComm = (idx: number) => ({ id: `c-${idx}`, unit_code: `P-${idx}`, developer_name: 'Emaar', status: 'claimable', expected_amount: 10_000 });
  m.commissions.mockImplementation(async (kind: string, _status?: string, page = 0, opts?: { developer?: string; overdue?: boolean }) => {
    if (kind === 'resale') {
      return { kind: 'resale', period: 'All', items: [], total: 0, totals: null, statuses: [] };
    }
    if (opts?.developer === 'dev-1' && opts?.overdue) {
      return {
        kind: 'developers',
        period: 'All',
        items: page === 0 ? Array.from({ length: 20 }, (_, i) => mkComm(i + 1)) : [mkComm(21), mkComm(22)],
        total: 22,
        totals: { count: 22, claimable: 220_000, claimableCount: 22, overdue: 22, overdueAmount: 220_000 },
        byDeveloper: [],
        statuses: ['claimable'],
      };
    }
    return {
      kind: 'developers',
      period: 'All',
      items: [mkComm(1)],
      total: 1,
      totals: { count: 1, claimable: 10_000, claimableCount: 1, overdue: 1, overdueAmount: 10_000 },
      byDeveloper: [{ developerId: 'dev-1', developerName: 'Emaar', claimable: 10_000, claimableCount: 1, claimed: 0, paid: 0, outstanding: 10_000, overdueCount: 1, overdueAmount: 10_000 }],
      statuses: ['claimable'],
    };
  });

  await wrap(<CommissionsScreen />);
  await fireEvent.press(await screen.findByText(/Developers|مطورين/));
  await waitFor(() => expect(screen.getByTestId('comm-dev-dev-1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('comm-dev-dev-1'));
  await fireEvent.press(await screen.findByText(/^(Overdue|متأخر)$/));
  await waitFor(() => expect(m.commissions).toHaveBeenCalledWith('developers', undefined, 0, { developer: 'dev-1', overdue: true, period: 'all' }));
  await screen.findByTestId('comm-c-20');

  await fireEvent(await screen.findByTestId('commissions-list'), 'endReached');
  await waitFor(() => expect(m.commissions).toHaveBeenCalledWith('developers', undefined, 1, { developer: 'dev-1', overdue: true, period: 'all' }));
  expect(await screen.findByTestId('comm-c-22')).toBeTruthy();

  await fireEvent.press(screen.getByText(/Resale|ريسيل/));
  await waitFor(() => expect(m.commissions).toHaveBeenCalledWith('resale', undefined, 0));
});

test('deals applies drill-through route filters, renders summary banner, and lets user dismiss filters', async () => {
  mockRouteParams = {
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-11-16T00:00:00.000Z',
    brokerId: 'b1',
    brokerRole: 'closer',
    market: 'resale',
    area: 'fifth-settlement',
  };
  m.deals.mockResolvedValue({
    items: [{ ref: 9, status: 'signed', client_name: 'Karim', unit_code: 'FS-9', price: 6000000, version: 1 }],
    more: false,
    totals: [],
    statuses: ['signed'],
    dealSummary: {
      deals: 1,
      volume: 6000000,
      commissionTotal: 90000,
      brokerShareTotal: 45000,
      commissionBasis: 'deal_commission',
      brokerRole: 'closer',
      unknownMarketCount: 2,
      unknownAreaCount: 1,
    },
  });

  await wrap(<DealsScreen />);
  await waitFor(() => expect(m.deals).toHaveBeenCalledWith(undefined, 0, {
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-11-16T00:00:00.000Z',
    brokerId: 'b1',
    brokerRole: 'closer',
    market: 'resale',
    area: 'fifth-settlement',
    summary: true,
  }));
  expect(await screen.findByTestId('deals-summary-banner')).toBeTruthy();
  expect(screen.getByTestId('deals-filter-market')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('deals-filter-market'));
  await waitFor(() => expect(m.deals).toHaveBeenLastCalledWith(undefined, 0, expect.objectContaining({
    from: '2026-11-01T00:00:00.000Z',
    brokerRole: 'closer',
  })));
  expect(m.deals.mock.calls.at(-1)?.[2]?.market).toBeUndefined();
});

test('the reports hub shows the Campaigns tab before Sources', async () => {
  m.campaignReport.mockResolvedValue({ range: { from: '2026-11-01', to: '2026-11-30' }, campaigns: [], byPlatform: [], totals: { spend: 0, leads: 0, deals: 0, commission: 0, perLead: null, perDeal: null }, previous: { range: { from: '2026-10-01', to: '2026-10-31' }, totals: { spend: 0, leads: 0, deals: 0, commission: 0, perLead: null, perDeal: null } }, series: [], insights: [], noCampaign: { leads: 0, deals: 0, commission: 0 }, noCampaignShare: 0, platforms: ['Facebook'], filters: { platforms: [], campaignIds: [] } });
  m.campaigns.mockResolvedValue({ items: [], platforms: ['Facebook'] });
  mockRouteParams = { initialTab: 'campaigns' };
  const client2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client2.setQueryData(['me'], {
    rights: { manager: true, agencyOwner: true },
    workspace: { tier: 'team', mode: 'team', members: 5, solo: false },
    nav: null,
  });
  await render(<QueryClientProvider client={client2}><ReportsHubScreen /></QueryClientProvider>);
  expect(await screen.findByTestId('hub-tab-campaigns')).toBeTruthy();
  expect(screen.getByTestId('hub-tab-sources')).toBeTruthy();
  expect(await screen.findByTestId('campaigns-screen')).toBeTruthy();
});

test('a duplicate-unit warning asks, then sends the yes', async () => {
  const { ApiClientError } = require('@wehdathub/shared');
  m.deals.mockResolvedValue({ items: [{ ref: 7, status: 'signed', client_name: 'Omar', unit_code: 'A-1', price: 5000000, version: 3, allowed: ['pending', 'signed', 'paid', 'cancelled'] }], more: false, totals: [], statuses: ['pending', 'signed', 'paid', 'cancelled'] });
  m.dealStatus.mockReset();
  m.dealStatus.mockRejectedValueOnce(new ApiClientError(409, 'error', null, { warning: 'duplicate_live_unit', message: 'Unit already has a deal' })).mockResolvedValue({ ok: true });
  await wrap(<DealsScreen />);
  await waitFor(() => expect(screen.getByTestId('deal-7')).toBeTruthy());
  await fireEvent.press(screen.getAllByText('اتحصّلت').at(-1)!);
  await fireEvent.press(await screen.findByTestId('confirm-warning'));
  await waitFor(() => expect(m.dealStatus).toHaveBeenLastCalledWith('D-0007', 'paid', 3, { confirm: true, confirm_duplicate: '1' }));
});
