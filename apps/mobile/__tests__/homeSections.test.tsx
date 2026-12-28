import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SearchScreen } from '../src/screens/SearchScreen';
import { useAuth } from '../src/auth';
import type { ApiBroker } from '@wehdathub/shared';
import { api } from '../src/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockNavigate = jest.fn();
jest.mock('../src/api', () => ({ api: { me: jest.fn().mockResolvedValue({}), plan: jest.fn().mockResolvedValue({}), searchShortcuts: jest.fn().mockResolvedValue({ groups: [] }), searchCredits: jest.fn().mockResolvedValue({ personal: { limit: null, remaining: null, used: 0 } }), search: jest.fn(), voiceToText: jest.fn(), ask: jest.fn(), askResults: jest.fn(), assistantQuery: jest.fn(), assignLead: jest.fn(), nudgeLead: jest.fn(), searchHome: jest.fn().mockResolvedValue({ hour: 9 }), overdueUnits: jest.fn(), today: jest.fn().mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 }), leads: jest.fn().mockResolvedValue({ items: [], more: false, total: 0, offset: 0, limit: 20 }), leadCounts: jest.fn().mockResolvedValue({ counts: {} }), team: jest.fn().mockResolvedValue({ items: [] }), answerAccess: jest.fn().mockResolvedValue({ ok: true }), accessRequests: jest.fn().mockResolvedValue({ total: 5, items: [{ id: 7, status: 'pending', created_at: '2026-12-01T10:00:00Z', code: 'A-1', broker_name: 'Sara', decided_by_name: null }] }) } }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn(), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useIsFocused: () => true }));

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } })}><SearchScreen /></QueryClientProvider>);
/** Lets the home query settle after the mock answers. */
const settle = () => act(async () => { await new Promise<void>((resolve) => setTimeout(() => resolve(), 20)); });

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockNavigate.mockReset();
  jest.mocked(api.searchHome).mockReset().mockResolvedValue({ hour: 9 });
});

test('data entry with no units to update sees no zero unit tile and no all-clear card', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'entry-zero', role: 'data_entry', name: 'Sara', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({ hour: 9, units: null });
  try {
    const result = await wrap();
    await screen.findByTestId('search-home');
    await settle();
    expect(screen.queryByTestId('home-overdue-total')).toBeNull();
    expect(screen.queryByTestId('home-all-clear')).toBeNull();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

type Extra = Record<string, unknown>;
const T = (key: string, label: string, count: number, open: object, extra: Extra = {}) => ({ key, label, hint: '', count, tone: 'urgent' as const, open, ...extra });
const N = (key: string, label: string, count: number, open: object, extra: Extra = {}) => ({ ...T(key, label, count, open, extra), tone: 'normal' as const });

test('owner home on Me draws the server tiles; the oldest wait shows on the tile', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-sec', role: 'owner', name: 'Tarek', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10, scope: 'me', failed: [], attention: { scope: 'me', scopeName: 'Me', scopes: ['agency', 'me'] },
    tiles: { urgent: [T('overdue_calls', 'Overdue calls', 2, { leads: { tab: 'overdue_calls' } }, { oldestAt: new Date(Date.now() - 2 * 3600_000).toISOString(), lead: { ref: 'L-1', dueAt: '2026-11-28T10:00:00Z' } })], rest: [] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-urgent');
    expect(screen.getByTestId('home-metric-overdue_calls')).toBeTruthy();
    expect(screen.getByText(/Oldest 2h ago/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-metric-overdue_calls'));
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { tab: 'overdue_calls', broker: 'owner-sec', label: 'Overdue calls' });
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('a lead queue tile with a per-broker count opens a breakdown, and a broker opens only their leads', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-breakdown', role: 'owner', name: 'Tarek', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10, scope: 'agency', failed: [],
    tiles: { urgent: [T('waiting', 'First contact overdue', 3, { leads: { queue: 'waiting-over-1h' } }, { byBroker: [{ id: 'b1', name: 'Ali', count: 2 }, { id: 'b2', name: 'Sara', count: 1 }] })], rest: [] },
  });
  try {
    const result = await wrap();
    await fireEvent.press(await screen.findByTestId('home-metric-waiting'));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(await screen.findByTestId('breakdown-b1')).toBeTruthy();
    // Name and count are separate texts, so the count stays on one side for Arabic and English names.
    expect(screen.getByText('\u200EAli')).toBeTruthy();
    expect(screen.getByText('\u200ESara')).toBeTruthy();
    expect(screen.getByTestId('breakdown-b1').props.accessibilityLabel).toBe('Ali · 2');
    await fireEvent.press(screen.getByTestId('breakdown-b1'));
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { queue: 'waiting-over-1h', broker: 'b1', label: 'First contact overdue · Ali' });
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('the leases tile keeps its three numbers apart and opens each list in scope', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-top3', role: 'owner', name: 'Yasser', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValue({
    hour: 10, scope: 'me', failed: [], attention: { scope: 'me', scopeName: 'Me', scopes: ['me'] },
    tiles: { urgent: [{ key: 'leases', label: 'Leases', hint: '', count: null, tone: 'urgent', leases: { expired: 2, soon: 1, unassigned: 0 } }], rest: [] },
  });
  try {
    const result = await wrap();
    expect(await screen.findByTestId('home-leases')).toBeTruthy();
    expect(screen.queryByTestId('home-scope')).toBeNull();
    expect(screen.queryByTestId('home-leases-unassigned')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-leases-expired'));
    expect(mockNavigate).toHaveBeenCalledWith('Leases', { expired: true, scope: 'me' });
    await fireEvent.press(screen.getByTestId('home-leases-soon'));
    expect(mockNavigate).toHaveBeenCalledWith('Leases', { soon: true, scope: 'me' });
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test("Home draws the server's tiles in its order, urgent first, and an unknown key as a plain tile", async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'broker-att', role: 'broker', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10, scope: 'me', failed: [], attention: { scope: 'me', scopeName: 'Me', scopes: ['me'] },
    tiles: {
      urgent: [T('overdue_calls', 'Overdue calls', 2, { leads: { tab: 'overdue_calls' } }), T('hot', 'Repeat offer views', 1, { leads: { tab: 'hot' } })],
      rest: [N('no_next_step', 'Leads without follow-up', 3, { leads: { tab: 'no_next_step' } }), N('brand_new', 'Something new', 5, {})],
    },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-attention-title');
    expect(screen.getByText('What needs attention · Me')).toBeTruthy();
    const urgent = within(screen.getByTestId('home-urgent'));
    expect(urgent.getByTestId('home-metric-overdue_calls')).toBeTruthy();
    expect(urgent.getByTestId('home-metric-hot')).toBeTruthy();
    const rest = within(screen.getByTestId('home-metrics'));
    expect(rest.getByText('Something new')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-metric-no_next_step'));
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', expect.objectContaining({ tab: 'no_next_step', broker: 'broker-att' }));
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('tiles that could not load say so with a retry, never all clear', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'broker-fail', role: 'broker', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({ hour: 10, scope: 'me', tiles: null, failed: ['tiles'], attention: { scope: 'me', scopeName: 'Me', scopes: ['me'] } });
  try {
    const result = await wrap();
    expect(await screen.findByTestId('home-tiles-failed')).toBeTruthy();
    expect(screen.queryByTestId('home-all-clear')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-tiles-retry'));
    await settle();
    expect(api.searchHome).toHaveBeenCalledTimes(2);
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('home keeps its fixed order: live lead card, agenda, What needs attention', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'order-broker', role: 'broker', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10, scope: 'me', failed: [], attention: { scope: 'me', scopeName: 'Me', scopes: ['me'] },
    tiles: { urgent: [T('overdue_calls', 'Overdue calls', 2, { leads: { tab: 'overdue_calls' } })], rest: [] },
    liveLeads: { kind: 'countdown', total: 1, more: 0, items: [{ ref: 'L-9', name: 'Hany', phone: null, source: null, want: null, broker: null, since: '2026-12-18T08:00:00Z', waitingMinutes: 3, timer: null }] },
    targetProgress: { scope: 'personal', from: '2026-12-01', to: '2026-12-31', target: 5, deals: 1, commission: null, daysLeft: 13 },
  } as never);
  try {
    const result = await wrap();
    await screen.findByTestId('live-leads');
    await settle();
    const ids: string[] = [];
    const walk = (node: unknown) => {
      const n = node as { props?: { testID?: string }; children?: unknown[] } | string | null;
      if (!n || typeof n === 'string') return;
      if (n.props?.testID && !ids.includes(n.props.testID)) ids.push(n.props.testID);
      (n.children ?? []).forEach(walk);
    };
    walk(screen.toJSON());
    const at = (id: string) => ids.indexOf(id);
    expect(at('live-leads')).toBeGreaterThan(-1);
    expect(at('live-leads')).toBeLessThan(at('today-details'));
    expect(at('today-details')).toBeLessThan(at('home-urgent'));
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('a follow-up tile: split by broker, the whole list and an actions menu; requests are answered under their tile', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-tiles', role: 'owner', name: 'Tarek', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValue({
    hour: 10, scope: 'agency', failed: [], attention: { scope: 'agency', scopeName: 'Agency', scopes: ['agency', 'me'] },
    tiles: { urgent: [
      T('waiting', 'First contact overdue', 3, { leads: { queue: 'waiting-over-1h' } }, { byBroker: [{ id: 'b1', name: 'Ali', count: 3 }] }),
      T('approvals', 'Owner details requests', 1, { screen: 'access-requests' }),
    ], rest: [] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-urgent');
    expect(screen.getByTestId('home-approvals')).toBeTruthy();
    expect(screen.queryByTestId('home-request-7')).toBeNull();
    // A request is answered under its tile; approving access is confirmed first.
    await fireEvent.press(screen.getByTestId('home-approvals'));
    await fireEvent.press(await screen.findByTestId('home-approve-7'));
    expect(api.answerAccess).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('home-approve-confirm-7'));
    await settle();
    expect(api.answerAccess).toHaveBeenCalledWith(7, true);
    await fireEvent.press(screen.getByTestId('home-requests-all-approvals'));
    expect(mockNavigate).toHaveBeenCalledWith('Requests');
    expect(screen.queryByTestId('home-waiting-1h-ask')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-metric-waiting'));
    expect(await screen.findByTestId('breakdown-b1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('breakdown-all'));
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', expect.objectContaining({ queue: 'waiting-over-1h', label: 'First contact overdue' }));
    // Without in-place lead actions, the report button runs directly instead of opening a one-button sheet.
    await fireEvent.press(screen.getByTestId('home-waiting-1h-menu'));
    expect(screen.queryByTestId('home-waiting-1h-ask')).toBeNull();
    expect(screen.queryByTestId('home-all-clear')).toBeNull();
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('a manager switches between Company and Me; Company shows their own showing within the hour, and the live card under the urgent tiles', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'mgr', role: 'manager', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValue({
    hour: 10, scope: 'agency', failed: [], attention: { scope: 'agency', scopeName: 'Agency', scopes: ['agency', 'me'] },
    tiles: { urgent: [T('unassigned', 'Leads to assign', 4, { leads: { queue: 'unassigned' } })], rest: [] },
    reminder: { ref: 'L-4', name: 'Hala', at: new Date(Date.now() + 20 * 60_000).toISOString() },
    liveLeads: { kind: 'assign', total: 4, more: 3, items: [{ ref: 'L-1', name: 'Mona', phone: null, source: null, want: null, broker: null, since: '2026-12-18T08:00:00Z', waitingMinutes: 5, timer: null }] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-urgent');
    await settle();
    const scopes = within(screen.getByTestId('home-scope'));
    expect(scopes.getByText('Agency')).toBeTruthy();
    expect(scopes.getByText('Me')).toBeTruthy();
    expect(screen.queryByTestId('today-details')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-reminder'));
    expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-4' });
    const ids: string[] = [];
    const walk = (node: unknown) => {
      const n = node as { props?: { testID?: string }; children?: unknown[] } | string | null;
      if (!n || typeof n === 'string') return;
      if (n.props?.testID && !ids.includes(n.props.testID)) ids.push(n.props.testID);
      (n.children ?? []).forEach(walk);
    };
    walk(screen.toJSON());
    expect(ids.indexOf('home-urgent')).toBeGreaterThan(-1);
    expect(ids.indexOf('home-urgent')).toBeLessThan(ids.indexOf('live-leads'));
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});
