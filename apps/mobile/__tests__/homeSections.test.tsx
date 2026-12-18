import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SearchScreen } from '../src/screens/SearchScreen';
import { useAuth } from '../src/auth';
import type { ApiBroker } from '@wehdathub/shared';
import { api } from '../src/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockNavigate = jest.fn();
jest.mock('../src/api', () => ({ api: { me: jest.fn().mockResolvedValue({}), plan: jest.fn().mockResolvedValue({}), searchShortcuts: jest.fn().mockResolvedValue({ groups: [] }), searchCredits: jest.fn().mockResolvedValue({ personal: { limit: null, remaining: null, used: 0 } }), search: jest.fn(), voiceToText: jest.fn(), ask: jest.fn(), askResults: jest.fn(), assistantQuery: jest.fn(), assignLead: jest.fn(), nudgeLead: jest.fn(), searchHome: jest.fn().mockResolvedValue({ hour: 9 }), overdueUnits: jest.fn(), today: jest.fn().mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 }), leads: jest.fn().mockResolvedValue({ items: [], more: false, total: 0, offset: 0, limit: 20 }), leadCounts: jest.fn().mockResolvedValue({ counts: {} }), team: jest.fn().mockResolvedValue({ items: [] }) } }));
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

test('owner home: agency and mine sections, and zero-count cards are hidden', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-sec', role: 'owner', name: 'Tarek', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10,
    priorities: [
      { id: 'overdue', urgency: 'high', count: 2, action: { kind: 'leads_tab', tab: 'overdue' }, lead: { ref: 'L-1', dueAt: '2026-11-28T10:00:00Z' } },
      { id: 'waiting-over-1h', urgency: 'high', count: 0, action: { kind: 'queue', queue: 'waiting-over-1h' } },
    ],
    mine: [{ id: 'calls', urgency: 'medium', count: 1, action: { kind: 'leads_tab', tab: 'due_today' } }],
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-section-agency');
    expect(screen.getByTestId('home-section-mine')).toBeTruthy();
    expect(screen.getByTestId('home-late')).toBeTruthy();
    expect(screen.getByTestId('home-calls')).toBeTruthy();
    expect(screen.queryByTestId('home-waiting-1h')).toBeNull();
    expect(screen.getAllByText('Follow-up past due').length).toBeGreaterThan(0);
    expect(screen.getByText(/Due:/)).toBeTruthy();
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});
test('owner home: a section with nothing in it is not shown', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-empty-mine', role: 'manager', name: 'Nour', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10,
    priorities: [{ id: 'overdue', urgency: 'high', count: 2, action: { kind: 'leads_tab', tab: 'overdue' } }],
    mine: [],
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-section-agency');
    expect(screen.queryByTestId('home-section-mine')).toBeNull();
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('a lead queue card with a per-broker count opens a breakdown, and a broker opens only their leads', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-breakdown', role: 'owner', name: 'Tarek', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10,
    priorities: [{
      id: 'unassigned', urgency: 'high', count: 3, action: { kind: 'queue', queue: 'unassigned' },
      byBroker: [{ id: 'b1', name: 'Ali', count: 2 }, { id: 'b2', name: 'Sara', count: 1 }],
    }],
  });
  try {
    const result = await wrap();
    await fireEvent.press(await screen.findByTestId('home-unassigned'));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(await screen.findByTestId('breakdown-b1')).toBeTruthy();
    // Name and count are separate texts, so the count stays on one side for Arabic and English names.
    expect(screen.getByText('\u200EAli')).toBeTruthy();
    expect(screen.getByText('\u200ESara')).toBeTruthy();
    expect(screen.getByTestId('breakdown-b1').props.accessibilityLabel).toBe('Ali · 2');
    await fireEvent.press(screen.getByTestId('breakdown-b1'));
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { queue: 'unassigned', broker: 'b1', label: 'Unassigned leads · Ali' });
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('Home caps Needs attention to top 3 with See all N and syncs solo owner scope to server data.scope', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'owner-top3', role: 'owner', name: 'Yasser', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValue({
    hour: 10,
    scope: 'me',
    priorities: [
      { id: 'overdue', urgency: 'high', count: 2, action: { kind: 'leads_tab', tab: 'overdue_calls', mine: true } },
      { id: 'waiting-over-1h', urgency: 'high', count: 1, action: { kind: 'queue', queue: 'waiting-over-1h', mine: true } },
      { id: 'calls', urgency: 'medium', count: 3, action: { kind: 'leads_tab', tab: 'calls_today', mine: true } },
      { id: 'new-leads', urgency: 'medium', count: 4, action: { kind: 'queue', queue: 'new-under-1h', mine: true } },
      { id: 'leases-soon', urgency: 'low', count: 1, action: { kind: 'screen', screen: 'Leases', soon: true } },
    ],
    mine: [],
  });
  try {
    const result = await wrap();
    expect(await screen.findByTestId('home-late')).toBeTruthy();
    expect(screen.getByTestId('priorities-right-now')).toBeTruthy();
    expect(screen.queryByTestId('home-scope')).toBeNull();
    expect(screen.getByTestId('home-waiting-1h')).toBeTruthy();
    expect(screen.getByTestId('home-calls')).toBeTruthy();
    expect(screen.queryByTestId('home-new-leads')).toBeNull();
    expect(screen.queryByTestId('home-leases')).toBeNull();
    expect(screen.getByTestId('home-see-all-priorities')).toBeTruthy();
    expect(screen.getByText('See all 5')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('home-see-all-priorities'));
    expect(await screen.findByTestId('home-new-leads')).toBeTruthy();
    expect(screen.getByTestId('home-leases')).toBeTruthy();
    expect(screen.getByText('Show fewer')).toBeTruthy();
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test("What needs attention follows the server's list in its order, hides zeros and opens each row's list", async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'broker-att', role: 'broker', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10, scope: 'me',
    attention: { scope: 'me', scopeName: 'Me', scopes: ['me'], items: [
      { key: 'overdue_calls', label: 'Overdue calls', count: 2, list: { tab: 'overdue_calls' } },
      { key: 'overdue_viewings', label: 'Overdue showings', count: 0, calendar: 'overdue' },
      { key: 'viewings_today', label: 'Showings left today', count: 1, calendar: 'today' },
      { key: 'no_next_step', label: 'No next step', count: 3, list: { tab: 'no_next_step' } },
    ] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-attention-title');
    expect(screen.getByText('What needs attention · Me')).toBeTruthy();
    expect(screen.queryByTestId('home-metric-overdue_viewings')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-metric-no_next_step'));
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', expect.objectContaining({ tab: 'no_next_step', broker: 'broker-att' }));
    await fireEvent.press(screen.getByTestId('home-metric-viewings_today'));
    expect(mockNavigate).toHaveBeenCalledWith('Calendar', expect.objectContaining({ homeQueue: 'today', scope: 'me' }));
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('home keeps its fixed order: live lead card, agenda, What needs attention, then performance', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'order-broker', role: 'broker', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockResolvedValueOnce({
    hour: 10,
    attention: { scope: 'me', scopeName: 'Me', scopes: ['me'], items: [{ key: 'overdue_calls', label: 'Overdue calls', count: 2, list: { tab: 'overdue_calls' } }] },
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
    expect(at('today-details')).toBeLessThan(at('home-metrics-wrap'));
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});
