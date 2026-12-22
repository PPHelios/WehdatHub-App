import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SearchScreen } from '../src/screens/SearchScreen';
import { useAuth } from '../src/auth';
import type { ApiBroker, SearchHomeData } from '@wehdathub/shared';
import { api } from '../src/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockNavigate = jest.fn();
jest.mock('../src/api', () => ({ api: { me: jest.fn().mockResolvedValue({}), assistantCancel: jest.fn().mockResolvedValue({ ok: true }), searchCredits: jest.fn().mockResolvedValue({ personal: { limit: null, remaining: null, used: 0 } }), search: jest.fn(), voiceToText: jest.fn(), ask: jest.fn(), askResults: jest.fn(), assistantQuery: jest.fn(), assignLead: jest.fn(), nudgeLead: jest.fn(), searchHome: jest.fn().mockResolvedValue({ hour: 9 }), overdueUnits: jest.fn(), today: jest.fn().mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 }), leads: jest.fn().mockResolvedValue({ items: [], more: false, total: 0, offset: 0, limit: 20 }), leadCounts: jest.fn().mockResolvedValue({ counts: {} }), team: jest.fn().mockResolvedValue({ items: [] }) } }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn(), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));
let mockTabPress: (() => void) | undefined;
let mockIsFocused = true;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, isFocused: () => mockIsFocused, addListener: (_e: string, cb: () => void) => { mockTabPress = cb; return () => undefined; } }),
  useIsFocused: () => true,
}));

const mocked = api as unknown as { assistantQuery: jest.Mock };
const bucket = { from: '2026-12-01', to: '2026-12-07', total: 3, values: [1, 1, 1] };
const homeData = (scope: string) => ({ hour: 9, scope, failed: [], tiles: { urgent: [], rest: [] }, attention: { scope, scopeName: scope === 'me' ? 'Me' : 'Agency', scopes: ['agency', 'me'] }, newLeadsSeries: { today: bucket, week: bucket, month: bucket }, leadStages: { from: '2026-12-01', to: '2026-12-07', cohort: [] } }) as unknown as SearchHomeData;
const answerNone = { intent: 'unit_search', headline: '', aiUsed: false, cards: [], units: { status: 'none', source: 'parser', total: 0, items: [] } };

beforeEach(async () => {
  await AsyncStorage.clear();
  useAuth.setState({ broker: { id: 'owner-s', role: 'owner', name: 'Tarek', lang: 'en' } as ApiBroker });
  jest.clearAllMocks();
  mockIsFocused = true;
  mockTabPress = undefined;
  mocked.assistantQuery.mockReset().mockResolvedValue(answerNone);
  jest.mocked(api.searchHome).mockReset().mockImplementation(async (_w, scope) => homeData(scope ?? 'agency'));
});

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><SearchScreen /></QueryClientProvider>);

test('Home keeps its window and scope after a chat', async () => {
  await wrap();
  await fireEvent.press(within(await screen.findByTestId('home-scope')).getByText('Me'));
  await fireEvent.press(within(await screen.findByTestId('home-leads-window')).getByText('Today'));
  await waitFor(() => expect(api.searchHome).toHaveBeenLastCalledWith('today', 'me'));
  await fireEvent.changeText(screen.getByTestId('search-input'), 'villa');
  await fireEvent.press(screen.getByTestId('search-go'));
  await screen.findByTestId('new-conversation');
  await fireEvent.press(screen.getByTestId('new-conversation'));
  await screen.findByTestId('home-scope');
  await waitFor(() => expect(api.searchHome).toHaveBeenLastCalledWith('today', 'me'));
});

test('the Dashboard button opens the personal dashboard when Home shows Me', async () => {
  await wrap();
  await fireEvent.press(within(await screen.findByTestId('home-scope')).getByText('Me'));
  await fireEvent.press(await screen.findByTestId('home-open-dashboard'));
  expect(mockNavigate).toHaveBeenCalledWith('Dashboard', expect.objectContaining({ tab: 'pipeline', scope: 'broker:owner-s' }));
});

test('pressing the Search tab from another tab keeps the chat; pressing it while here resets', async () => {
  await wrap();
  await fireEvent.changeText(screen.getByTestId('search-input'), 'villa');
  await fireEvent.press(screen.getByTestId('search-go'));
  await screen.findByTestId('new-conversation');
  mockIsFocused = false;
  await act(async () => { mockTabPress?.(); });
  expect(screen.getByTestId('new-conversation')).toBeTruthy();
  mockIsFocused = true;
  await act(async () => { mockTabPress?.(); });
  await waitFor(() => expect(screen.queryByTestId('new-conversation')).toBeNull());
});
