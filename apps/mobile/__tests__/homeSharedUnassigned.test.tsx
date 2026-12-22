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
jest.mock('../src/api', () => ({ api: { me: jest.fn(), searchCredits: jest.fn().mockResolvedValue({ personal: { limit: null, remaining: null, used: 0 } }), search: jest.fn(), voiceToText: jest.fn(), ask: jest.fn(), askResults: jest.fn(), assistantQuery: jest.fn(), assignLead: jest.fn(), nudgeLead: jest.fn(), searchHome: jest.fn().mockResolvedValue({ hour: 9 }), overdueUnits: jest.fn(), today: jest.fn().mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 }), leads: jest.fn().mockResolvedValue({ items: [], more: false, total: 0, offset: 0, limit: 20 }), leadCounts: jest.fn().mockResolvedValue({ counts: {} }), team: jest.fn().mockResolvedValue({ items: [] }) } }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn(), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useIsFocused: () => true }));

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } })}><SearchScreen /></QueryClientProvider>);
/** Lets the home query settle after the mock answers. */
const settle = () => act(async () => { await new Promise<void>((resolve) => setTimeout(() => resolve(), 20)); });

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockNavigate.mockReset();
});

const tile = (key: string, label: string, count: number, open: object, tone: 'urgent' | 'normal' = 'urgent') => ({ key, label, hint: '', count, tone, open });

test('the unassigned leads a broker can take show as a tile that opens the unassigned queue', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'broker-shared', role: 'broker', name: 'Omar', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockReset().mockResolvedValueOnce({
    hour: 10, scope: 'me', failed: [],
    tiles: { urgent: [tile('claimable', 'Unassigned leads you can take', 4, { leads: { queue: 'unassigned' } })], rest: [] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-metric-claimable');
    expect(screen.getByText('Unassigned leads you can take')).toBeTruthy();
    fireEvent.press(screen.getByTestId('home-metric-claimable'));
    // The shared queue is the agency's, so the broker's own scope is not added.
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { queue: 'unassigned', label: 'Unassigned leads you can take' });
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('Company: the unassigned tile stays, and the live card of waiting leads sits under the urgent tiles', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'boss', role: 'owner', name: 'Boss', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockReset().mockResolvedValue({
    hour: 10, scope: 'agency', attention: { scope: 'agency', scopeName: 'Agency', scopes: ['agency', 'me'] }, failed: [],
    tiles: { urgent: [tile('unassigned', 'Leads to assign', 4, { leads: { queue: 'unassigned' } })], rest: [] },
    liveLeads: { kind: 'assign', total: 4, more: 3, items: [{ ref: 'L-1', name: 'Mona', phone: null, source: null, want: null, broker: null, since: '2026-12-18T08:00:00Z', waitingMinutes: 5, timer: null }] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('live-leads');
    await settle();
    expect(screen.getByTestId('home-metric-unassigned')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('live-actions-L-1'));
    expect(screen.queryByTestId('live-ask')).toBeTruthy();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});
