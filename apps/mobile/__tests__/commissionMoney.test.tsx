import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../src/api';
import { AdsCard, MonthsCard, TeamsCard } from '../src/components/CommissionGrowth';
import { CommissionsScreen } from '../src/screens/DealsScreens';
import { DashboardScreen } from '../src/screens/InsightsScreens';

let mockParams: Record<string, unknown> | undefined;
const mockNavigate = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: mockParams }), useNavigation: () => ({ navigate: mockNavigate, setOptions: jest.fn() }) }));
jest.mock('../src/auth', () => ({ currentLang: () => 'en', useAuth: Object.assign(() => ({ state: { status: 'in' } }), { getState: () => ({ own: null }) }) }));
jest.mock('../src/rights', () => ({ useRights: () => ({ agencyOwner: true, manager: true, recordMoney: true }) }));
jest.mock('../src/api', () => ({ api: { commissionMoney: jest.fn(), dealMoney: jest.fn(), dealMoneyCommand: jest.fn(), team: jest.fn(), dashboard: jest.fn() } }));

const side = (payer: string, minor: string) => ({ payer, name: null, currency: 'EGP', balanceId: `bal-${payer}`, commissionId: null, agreed_minor: minor, collected_minor: '0', outstanding_minor: minor, due_on: '2026-12-01', daysLate: 5 });
const deal = { dealId: 'd1', ref: 7, client: 'Mona Adel', phone: '01055550001', unit: 'HP301', closer: 'Sara', total: { EGP: '10000000' }, dueOn: '2026-12-01', daysLate: 5, canReceive: true,
  parties: [side('buyer', '6000000'), side('seller', '4000000')], payees: [] };
const reply = (view: string) => ({ current: { view, summary: { collected: {}, owed: { EGP: '10000000' }, late: { EGP: '10000000' }, payout: {}, office: {} }, estimates: { collected: 0, owed: 100000, late: 100000, payout: 0, office: 0 },
  counts: { owed: 1, late: 1, noDate: 0 }, noRate: [{ brokerId: 'b2', name: 'Omar' }], deals: [deal], dealsTotal: 1, page: 0, pageSize: 20 } });
const money = jest.mocked(api.commissionMoney), command = jest.mocked(api.dealMoneyCommand);
const open = async (ui = <CommissionsScreen />) => await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  money.mockImplementation(async (_period, o) => reply(o?.view ?? 'owed') as never);
  jest.mocked(api.team).mockResolvedValue({ items: [{ id: 'b1', name: 'Sara', role: 'broker' }, { id: 'b2', name: 'Omar', role: 'team_lead' }] } as never);
  jest.mocked(api.dealMoney).mockResolvedValue({ balances: [], canConfigure: true });
  command.mockResolvedValue({ ok: true });
});

test('an attention item opens late commission for its team; one card holds both sides and records them', async () => {
  mockParams = { kind: 'money', view: 'late', period: 'all', team: 'b2' };
  await open();
  await screen.findByTestId('cm-deal-7');
  expect(money).toHaveBeenCalledWith('all', { view: 'late', team: 'b2', page: 0 });
  expect(screen.getByText('Days late: 5')).toBeTruthy();
  expect(screen.getByText(/No commission rate: Omar/)).toBeTruthy();
  expect(screen.getByText(/60,000 EGP/)).toBeTruthy();
  expect(screen.getByTestId('cm-collected')).toBeTruthy(); // zero is an answer here

  await fireEvent.press(screen.getByTestId('cm-all-7'));
  await fireEvent.press(await screen.findByText('Save'));
  await waitFor(() => expect(command).toHaveBeenCalledWith('D-0007', { action: 'receive_all', idem: expect.any(String) }));
  await waitFor(() => expect(screen.queryByText('Save')).toBeNull()); // the quick step closes itself

  await fireEvent.press(screen.getByTestId('cm-only-seller-7'));
  await fireEvent.press(await screen.findByText('Save'));
  await waitFor(() => expect(command).toHaveBeenLastCalledWith('D-0007', { action: 'collect', balanceId: 'bal-seller', amount: '40000.00', idem: expect.any(String) }));
});

test('a side held by the broker shows it, offers the handover instead of "only paid", and no call for it', async () => {
  money.mockImplementation(async () => ({ current: { ...reply('owed').current, deals: [{ ...deal, parties: [{ ...side('buyer', '6000000'), with_brokers_minor: '6000000' }, side('seller', '4000000')] }] } }) as never);
  await open();
  await screen.findByTestId('cm-deal-7');
  expect(screen.getByText('With the broker · Buyer')).toBeTruthy();
  expect(screen.queryByTestId('cm-only-buyer-7')).toBeNull();
  expect(screen.getByTestId('cm-only-seller-7')).toBeTruthy();
  expect(screen.getByTestId('cm-handover-buyer-7')).toBeTruthy();
  expect(screen.queryByTestId('cm-call-7')).toBeNull();
});

test('money is the first tab for those who record it, and a number opens its own deals', async () => {
  await open();
  await fireEvent.press(await screen.findByTestId('cm-payout'));
  await waitFor(() => expect(money).toHaveBeenLastCalledWith('month', { view: 'payout', page: 0 }));
  expect(await screen.findByTestId('cm-payout-7')).toBeTruthy();
});

test('dashboard growth cards open the month, the team, its late money and the campaign', async () => {
  const onMonth = jest.fn(), onTeam = jest.fn(), onLate = jest.fn(), onCampaign = jest.fn();
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, deals: 1, commission: 5, collected: 4000, owed: 1000 }));
  await render(<>
    <MonthsCard months={months} lang="en" onMonth={onMonth} />
    <TeamsCard teams={[{ id: 't1', name: 'Omar', leads: 3, responseMin: 9, viewings: 2, deals: 1, commission: 100, late: 50 }]} lang="en" minutes={(m) => `${m} min`} onTeam={onTeam} onLate={onLate} />
    <AdsCard ads={{ spend: 30000, leads: 4, deals: 2, commission: 90000, noCampaign: { leads: 6 }, campaigns: [{ id: 'c1', name: 'Launch', spend: 30000, leads: 4, deals: 2, commission: 90000 }], more: false }} lang="en" onCampaign={onCampaign} onAll={jest.fn()} />
  </>);
  expect(screen.queryByTestId('month-2026-02')).toBeNull();
  await fireEvent.press(screen.getByText('Last 12 months'));
  await fireEvent.press(screen.getByTestId('month-2026-02'));
  expect(onMonth).toHaveBeenCalledWith({ from: '2026-02-01', to: '2026-02-28' });
  await fireEvent.press(screen.getByTestId('team-t1'));
  await fireEvent.press(screen.getByTestId('team-late-t1'));
  await fireEvent.press(screen.getByTestId('ads-c1'));
  expect([onTeam, onLate, onCampaign].map((f) => f.mock.calls[0][0])).toEqual(['t1', 't1', 'c1']);
  expect(screen.getByText(/not counted here: 6/)).toBeTruthy();
});

test('the dashboard money tab opens a number for the same days, and the rest for all time', async () => {
  const { summary, estimates, counts, noRate } = reply('owed').current;
  jest.mocked(api.dashboard).mockResolvedValue({ days: 30, window: { from: '2026-11-24T10:00:00Z', to: '2026-12-24T10:00:00Z' }, weekly: [], sources: [], pipeline: {}, unassigned: 0, uncontacted: 0, overdue: 0,
    units: { active: 0, stale: 0 }, deals: { n: 2, commission: 100, value: 5 }, leads: 1, board: [], commission: { summary, estimates, counts, noRate, months: [], teams: [], ads: null } } as never);
  await open(<DashboardScreen />);
  await fireEvent.press(await screen.findByTestId('dash-tab-money'));
  await fireEvent.press(screen.getByTestId('cm-collected'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Commissions', { kind: 'money', view: 'collected', period: 'all', from: '2026-11-24', to: '2026-12-24' });
  await fireEvent.press(screen.getByTestId('cm-late'));
  expect(mockNavigate).toHaveBeenLastCalledWith('Commissions', { kind: 'money', view: 'late', period: 'all' });
});
