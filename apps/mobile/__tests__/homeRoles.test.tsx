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

test('solo home: one list with no section titles, and no assign or breakdown', async () => {
  const previous = useAuth.getState().broker;
  const previousStatus = useAuth.getState().status;
  useAuth.setState({ status: 'signedIn', broker: { id: 'solo-owner', role: 'owner', name: 'Yasser', lang: 'en' } as ApiBroker });
  jest.mocked(api.me).mockResolvedValue({ rights: { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: true, agencyOwner: true, dataEntry: false, teamLead: false }, workspace: { solo: true } } as never);
  jest.mocked(api.searchHome).mockReset().mockResolvedValueOnce({
    hour: 10, scope: 'me', attention: { scope: 'me', scopeName: 'Me', scopes: ['me'] }, failed: [],
    tiles: { urgent: [{ key: 'overdue_calls', label: 'Overdue calls', hint: 'Still need follow-up', count: 2, tone: 'urgent', open: { leads: { tab: 'overdue_calls' } }, canAssign: true,
      lead: { ref: 'L-9', version: 1, assigneeId: 'x', recommendedBroker: { id: 'b9', name: 'Sara' } } }], rest: [] },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-metric-overdue_calls');
    expect(screen.queryByTestId('home-scope')).toBeNull();
    expect(screen.queryByTestId('home-section-agency')).toBeNull();
    expect(screen.queryByTestId('home-section-mine')).toBeNull();
    expect(screen.queryByText('Agency')).toBeNull();
    expect(screen.queryByText('Mine')).toBeNull();
    expect(screen.queryByTestId('overdue-assign')).toBeNull();
    fireEvent.press(screen.getByTestId('home-metric-overdue_calls'));
    expect(screen.queryByTestId('home-breakdown')).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { tab: 'overdue_calls', broker: 'solo-owner', label: 'Overdue calls' });
    await settle();
    await result.unmount();
  } finally {
    jest.mocked(api.me).mockReset();
    useAuth.setState({ broker: previous, status: previousStatus });
  }
});

test('a manager switches between Company and Me from the scopes the server sends', async () => {
  const previous = useAuth.getState().broker;
  const previousStatus = useAuth.getState().status;
  useAuth.setState({ status: 'signedIn', broker: { id: 'mgr', role: 'manager', name: 'Mona', lang: 'en' } as ApiBroker });
  jest.mocked(api.me).mockResolvedValue({ rights: { manager: true } } as never);
  jest.mocked(api.searchHome).mockReset().mockResolvedValue({
    hour: 10, scope: 'agency', attention: { scope: 'agency', scopeName: 'Agency', scopes: ['agency', 'me'] }, failed: [],
    tiles: { urgent: [], rest: [] }, reminder: { ref: 'L-4', name: 'Hala', at: new Date(Date.now() + 20 * 60_000).toISOString() },
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-scope');
    expect(screen.getByText('Agency')).toBeTruthy();
    expect(screen.getByText('Me')).toBeTruthy();
    // Company has no agenda: the manager's own showing within the hour, labelled Me.
    expect(screen.getByTestId('home-reminder')).toBeTruthy();
    fireEvent.press(screen.getByTestId('home-reminder'));
    expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-4' });
    await settle();
    await result.unmount();
  } finally {
    jest.mocked(api.me).mockReset();
    useAuth.setState({ broker: previous, status: previousStatus });
  }
});
