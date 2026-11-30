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

test('team lead home: a Team section for the team items and a Mine section for their own', async () => {
  const previous = useAuth.getState().broker;
  useAuth.setState({ broker: { id: 'lead-sec', role: 'team_lead', name: 'Hany', lang: 'en' } as ApiBroker });
  jest.mocked(api.searchHome).mockReset().mockResolvedValueOnce({
    hour: 10,
    priorities: [{ id: 'overdue', urgency: 'high', count: 3, action: { kind: 'leads_tab', tab: 'overdue' },
      byBroker: [{ id: 'b1', name: 'Ali', count: 2 }, { id: 'b2', name: 'Sara', count: 1 }] }],
    mine: [{ id: 'calls', urgency: 'medium', count: 1, action: { kind: 'leads_tab', tab: 'due_today', mine: true } }],
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-section-team');
    expect(within(screen.getByTestId('home-section-team')).getByText('Team')).toBeTruthy();
    expect(screen.getByTestId('home-section-mine')).toBeTruthy();
    expect(screen.getByText('Mine')).toBeTruthy();
    expect(screen.getByTestId('home-late')).toBeTruthy();
    await settle();
    await result.unmount();
  } finally {
    useAuth.setState({ broker: previous });
  }
});

test('solo home: one list with no section titles, and no assign or breakdown', async () => {
  const previous = useAuth.getState().broker;
  const previousStatus = useAuth.getState().status;
  useAuth.setState({ status: 'signedIn', broker: { id: 'solo-owner', role: 'owner', name: 'Yasser', lang: 'en' } as ApiBroker });
  jest.mocked(api.me).mockResolvedValue({ rights: { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: true, agencyOwner: true, dataEntry: false, teamLead: false }, workspace: { solo: true } } as never);
  jest.mocked(api.searchHome).mockReset().mockResolvedValueOnce({
    hour: 10,
    priorities: [{ id: 'overdue', urgency: 'high', count: 2, action: { kind: 'leads_tab', tab: 'overdue' }, canAssign: true,
      lead: { ref: 'L-9', version: 1, assigneeId: 'x', recommendedBroker: { id: 'b9', name: 'Sara' } } }],
    mine: [],
  });
  try {
    const result = await wrap();
    await screen.findByTestId('home-late');
    expect(screen.queryByTestId('home-section-agency')).toBeNull();
    expect(screen.queryByTestId('home-section-mine')).toBeNull();
    expect(screen.queryByText('Agency')).toBeNull();
    expect(screen.queryByText('Mine')).toBeNull();
    expect(screen.queryByTestId('overdue-assign')).toBeNull();
    fireEvent.press(screen.getByTestId('home-late'));
    expect(screen.queryByTestId('home-breakdown')).toBeNull();
    await settle();
    await result.unmount();
  } finally {
    jest.mocked(api.me).mockReset();
    useAuth.setState({ broker: previous, status: previousStatus });
  }
});
