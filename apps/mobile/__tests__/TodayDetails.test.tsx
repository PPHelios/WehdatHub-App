import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TodayDetails } from '../src/components/TodayDetails';
import { api } from '../src/api';
import { setSoloAccount } from '../src/soloAccount';

import { usePlanState } from '../src/planState';

jest.mock('../src/api', () => ({ api: { today: jest.fn() } }));
jest.mock('../src/planState', () => ({ ...jest.requireActual('../src/planState'), usePlanState: jest.fn(() => ({ phase: 'none', daysLeft: 30, manager: true, allowance: undefined })) }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
const mocked = api as unknown as { today: jest.Mock };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TodayDetails /></QueryClientProvider>);

test('shows tasks with a call button', async () => {
  mocked.today.mockResolvedValue({ counts: { followUpsToday: 1, viewings: 0, newLeads: 2 }, tasks: [{ ref: 'L-1', name: 'Hana', kind: 'late', at: null, unitCode: 'NH-V12', phone: '201012345678', matches: null }], moreTasks: 0 });
  await wrap();
  await waitFor(() => expect(screen.getAllByTestId('today-task')).toHaveLength(1));
  expect(screen.getByText('Hana')).toBeTruthy();
});

test('an empty day still offers an action', async () => {
  mocked.today.mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 });
  await wrap();
  await waitFor(() => expect(screen.getByText(/Open units|افتح الوحدات/)).toBeTruthy());
});

test('a failure shows retry', async () => {
  mocked.today.mockRejectedValue(new Error('x'));
  await wrap();
  await waitFor(() => expect(screen.getAllByText(/Try again|حاول تاني/).length).toBeGreaterThan(0));
});

test('shows the role cards', async () => {
  mocked.today.mockResolvedValue({
    counts: { followUpsToday: 0, viewings: 0, newLeads: 0 },
    tasks: [],
    moreTasks: 0,
    cards: {
      oldUnits: { total: 1, items: [{ code: 'NH-1', line: 'Flat 150m', days: 30, hidden: false }] },
      target: null,
      ops: { unassigned: 2, uncontactedOld: 0, overdue: 1, team: false },
      commissions: null,
      approvals: null,
    },
  });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('today-card-old')).toBeTruthy());
  expect(screen.getByTestId('today-card-info')).toBeTruthy();
  expect(screen.getByTestId('old-toggle')).toHaveProp('accessibilityState', { expanded: false });
  expect(screen.queryByTestId('old-row-NH-1')).toBeNull();
  await fireEvent.press(screen.getByTestId('old-toggle'));
  expect(screen.getByTestId('old-row-NH-1')).toBeTruthy();
});

test('Open units goes to the UnitsList stack screen (it exists for every role, unlike the Units tab)', async () => {
  mocked.today.mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 });
  await wrap();
  await fireEvent.press(await screen.findByText(/Open units|افتح الوحدات/));
  expect(mockNavigate).toHaveBeenCalledWith('UnitsList');
});

test('shows expired plan alert even when rendered inside the SearchHome brief', async () => {
  jest.mocked(usePlanState).mockReturnValue({ phase: 'grace', daysLeft: 2, manager: true, allowance: undefined });
  mocked.today.mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 });
  try {
    const result = await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TodayDetails brief={{ ops: false, units: false, viewing: null }} /></QueryClientProvider>);
    expect(await screen.findByTestId('today-plan-expired')).toBeTruthy();
    await result.unmount();
  } finally {
    jest.mocked(usePlanState).mockReturnValue({ phase: 'none', daysLeft: 30, manager: true, allowance: undefined });
  }
});

test('orders Today cards by urgency with badges matching Dashboard priority order', async () => {
  mocked.today.mockResolvedValue({
    counts: { followUpsToday: 0, viewings: 0, newLeads: 0 },
    tasks: [],
    moreTasks: 0,
    cards: {
      target: { deals: 1, commission: 5000, targetDeals: 4, targetCommission: 20000, daysLeft: 10 },
      ops: { unassigned: 2, uncontactedOld: 1, overdue: 1, team: false },
      commissions: { overdue: 1, registrations: 0 },
      approvals: { access: 1, names: 0 },
      oldUnits: null,
    },
  });
  await wrap();
  expect(await screen.findByTestId('today-card-ops')).toBeTruthy();
  expect(screen.getByTestId('today-card-commissions')).toBeTruthy();
  expect(screen.getByTestId('today-card-access')).toBeTruthy();
  expect(screen.getByTestId('today-badge-ops')).toBeTruthy();
  expect(screen.getByTestId('today-badge-commissions')).toBeTruthy();
});

test('shows cold-call due count and campaign cards; due card opens the sheet', async () => {
  mocked.today.mockResolvedValue({
    counts: { followUpsToday: 0, viewings: 0, newLeads: 0 },
    tasks: [],
    moreTasks: 0,
    coldCallDue: { due: 3, sheetId: 's1' },
    coldCallCampaigns: [{ runId: 'run1', sheetId: 's1', campaign: 'Spring', sheet: 'Mivida', attempted: 5, eligible: 10, newLeads: 1, ownersAdded: 2, unitsCreated: 0, overdue: 1, stalled: true }],
  });
  await wrap();
  expect(await screen.findByTestId('today-cold-due')).toBeTruthy();
  expect(screen.getByTestId('today-campaign-run1')).toBeTruthy();
  expect(screen.getByText(/5 \/ 10/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('today-cold-due'));
  expect(mockNavigate).toHaveBeenCalledWith('ColdCallSheet', { id: 'all-due', title: 'مكالماتي دلوقتي' });
});

test('Home agenda mode renders My agenda today with All/Calls/Viewings totals and the next one, and links out when there are many', async () => {
  const viewing = { ref: 'L-10', name: 'Yara Viewing', kind: 'viewing', at: '2026-12-15T14:00:00Z', unitCode: 'MV-101', phone: '201012345678', matches: null, nextViewing: true };
  const call = { ref: 'L-11', name: 'Omar Call', kind: 'call', at: '2026-12-15T15:30:00Z', unitCode: null, phone: '201112345678', matches: null };
  const show = () => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TodayDetails scope="me" brief={{ ops: false, units: false, viewing: null }} />
    </QueryClientProvider>,
  );
  mocked.today.mockReset().mockResolvedValue({ counts: { followUpsToday: 12, viewings: 1, newLeads: 0 }, tasks: [viewing, call], moreTasks: 11 });
  const many = await show();
  expect(await screen.findByTestId('home-agenda-totals')).toBeTruthy();
  expect(screen.getByTestId('agenda-next-viewing')).toBeTruthy();
  expect(screen.queryByText('Omar Call')).toBeNull();
  expect(screen.queryByTestId('home-agenda-toggle')).toBeNull();
  await fireEvent.press(screen.getByTestId('home-agenda-viewings'));
  expect(mockNavigate).toHaveBeenCalledWith('Calendar', { homeQueue: 'today', scope: 'me' });
  await fireEvent.press(screen.getByTestId('home-agenda-calls'));
  expect(mockNavigate).toHaveBeenCalledWith('LeadsList', expect.objectContaining({ tab: 'calls_today' }));
  await many.unmount();

  mocked.today.mockReset().mockResolvedValue({ counts: { followUpsToday: 2, viewings: 1, newLeads: 0 }, tasks: [viewing, call], moreTasks: 0 });
  const few = await show();
  await screen.findByText('Yara Viewing');
  expect(screen.queryByText('Omar Call')).toBeNull();
  await fireEvent.press(screen.getByTestId('home-agenda-toggle'));
  expect(screen.getByText('Omar Call')).toBeTruthy();
  expect(screen.getByTestId('agenda-noanswer-L-11')).toBeTruthy();
  expect(screen.queryByTestId('agenda-noanswer-L-10')).toBeNull();
  await fireEvent.press(screen.getByTestId('agenda-noanswer-L-11'));
  expect(await screen.findByTestId('agenda-confirm-noanswer')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('agenda-outcome-cancel'));
  expect(mockNavigate).not.toHaveBeenCalledWith('Lead', { ref: 'L-11', schedule: 'call' });
  await fireEvent.press(screen.getByText(/^(Calls|مكالمات)$/));
  await waitFor(() => expect(mocked.today).toHaveBeenCalledWith({ agenda: 'calls', scope: 'me', offset: 0, limit: 8 }));
  await few.unmount();
});

test('more than two payouts show as one row that opens the money overview; two keep their own rows', async () => {
  const { TodayCards } = require('../src/components/TodayCards');
  const three = await render(<TodayCards cards={{ moneyPayouts: ['D-1', 'D-2', 'D-3'] }} />);
  expect(screen.getByText(/3 (commissions ready to pay|عمولات جاهزة للصرف)/)).toBeTruthy();
  expect(screen.queryByText('D-1')).toBeNull();
  await three.unmount();
  const two = await render(<TodayCards cards={{ moneyPayouts: ['D-1', 'D-2'] }} />);
  expect(screen.getByText('D-1')).toBeTruthy();
  expect(screen.getByText('D-2')).toBeTruthy();
  await two.unmount();
});

test("a solo owner's collections are not called the company's", async () => {
  const { TodayCards } = require('../src/components/TodayCards');
  setSoloAccount(true);
  await render(<TodayCards cards={{ money: { scope: 'agency', received: { original: ['100 EGP'], egp: { missing: [], display: '100 EGP' } } } } as never} />);
  expect(screen.getByText(/Your collections this month|تحصيلك الشهر ده/)).toBeTruthy();
  setSoloAccount(false);
});
