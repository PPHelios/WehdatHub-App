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

test('the unassigned leads a broker can take show as a card that opens the unassigned queue', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'broker-shared', role: 'broker', name: 'Omar', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockReset().mockResolvedValueOnce({
    hour: 10,
    priorities: [{ id: 'shared-unassigned', urgency: 'medium', count: 4, action: { kind: 'queue', queue: 'unassigned' } }],
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-shared-unassigned');
    expect(screen.getByText('Unassigned leads you can take')).toBeTruthy();
    fireEvent.press(screen.getByTestId('home-shared-unassigned'));
    expect(await screen.findByTestId('report-inline')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test.each([[4, false], [6, true]])('a manager card with 4 waiting leads: the unassigned tile of %i shows: %s', async (count, tileShown) => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'boss', role: 'owner', name: 'Boss', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockReset().mockResolvedValue({
    hour: 10,
    priorities: [{ id: 'unassigned', urgency: 'high', count, action: { kind: 'queue', queue: 'unassigned' } }],
    liveLeads: { kind: 'assign', total: 4, more: 3, items: [{ ref: 'L-1', name: 'Mona', phone: null, source: null, want: null, broker: null, since: '2026-12-18T08:00:00Z', waitingMinutes: 5, timer: null }] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('live-leads');
    await settle();
    expect(Boolean(screen.queryByTestId('home-unassigned'))).toBe(tileShown);
    if (!tileShown) await fireEvent.press(screen.getByTestId('live-actions-L-1'));
    expect(Boolean(screen.queryByTestId('live-ask'))).toBe(!tileShown);
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});
