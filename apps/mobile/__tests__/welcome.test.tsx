import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Rights } from '@wehdathub/shared';
import { WelcomeScreen, useWelcomeState, welcomeKey, welcomeTarget } from '../src/screens/WelcomeScreen';
import { useAuth } from '../src/auth';
import { api } from '../src/api';
import { track } from '../src/analytics';
import { meOptions } from '../src/queries';

const mockReset = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ reset: mockReset }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { units: jest.fn(), me: jest.fn(() => new Promise(() => undefined)) } }));
const mockStart = jest.fn();
jest.mock('../src/tour', () => ({ useTour: { getState: () => ({ start: mockStart }) } }));
jest.mock('../src/analytics', () => ({ track: jest.fn() }));
const units = api.units as unknown as jest.Mock;

const base: Rights = { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: false, agencyOwner: false, dataEntry: false, teamLead: false };
const open = (rights: Partial<Rights>, solo = false, offered = true) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(meOptions().queryKey, { rights: { ...base, ...rights }, workspace: { solo }, sample: { on: false, available: offered } } as never);
  return render(<QueryClientProvider client={qc}><WelcomeScreen /></QueryClientProvider>);
};
const skip = async () => { await fireEvent.press(screen.getByTestId('welcome-skip')); };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useAuth.setState({ broker: { id: 'b1', name: 'N', role: 'broker', lang: 'en' } as never });
});

test('one welcome page: the tour, or skip to their own account', async () => {
  await open({});
  expect(screen.getByText('Welcome to WehdatHub')).toBeTruthy();
  expect(screen.getByText(/quick tour of a sample office/)).toBeTruthy();
  expect(screen.getByText('Start the tour')).toBeTruthy();
  expect(screen.getByText('Skip')).toBeTruthy();
});

test('no sample office on offer: only Let’s start', async () => {
  await open({}, false, false);
  expect(screen.queryByTestId('welcome-tour')).toBeNull();
  expect(screen.queryByTestId('welcome-skip')).toBeNull();
  await fireEvent.press(screen.getByTestId('welcome-next'));
  await waitFor(() => expect(mockReset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Tabs' }] }));
  expect(track).toHaveBeenCalledWith('welcome_completed', { skipped: 0 });
});

test('Start the tour keeps the welcome as seen and leaves the page to the sample office', async () => {
  mockStart.mockResolvedValue(true);
  await open({ dataEntry: true });
  await fireEvent.press(screen.getByTestId('welcome-tour'));
  await waitFor(() => expect(mockStart).toHaveBeenCalled());
  expect(await AsyncStorage.getItem(welcomeKey('b1'))).toBe('1');
  expect(mockReset).not.toHaveBeenCalled();
});

test('a tour that cannot open lands on their own account instead', async () => {
  mockStart.mockResolvedValue(false);
  await open({});
  await fireEvent.press(screen.getByTestId('welcome-tour'));
  await waitFor(() => expect(mockReset).toHaveBeenCalled());
});

test('it is shown once: the flag is stored on finish, and read back as done', async () => {
  useAuth.setState({ broker: { id: 'b9', name: 'N', role: 'broker', lang: 'en' } as never });
  const state = () => renderHook(() => useWelcomeState('b9'));
  const first = await state();
  await waitFor(() => expect(first.result.current).toBe('show'));
  await open({});
  await skip();
  await waitFor(() => expect(mockReset).toHaveBeenCalled());
  expect(await AsyncStorage.getItem(welcomeKey('b9'))).toBe('1');
  const again = await state();
  await waitFor(() => expect(again.result.current).toBe('done'));
});

test('skip and finish fire welcome_completed with the skipped flag', async () => {
  await open({});
  await skip();
  await waitFor(() => expect(track).toHaveBeenCalledWith('welcome_completed', { skipped: 1 }));
});

test('brokers land on the tabs (Search, where practice is offered)', async () => {
  await open({});
  await skip();
  await waitFor(() => expect(mockReset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Tabs' }] }));
  expect(units).not.toHaveBeenCalled();
});

test('an owner or solo broker lands on Home even with no units', async () => {
  units.mockResolvedValueOnce({ total: 0 });
  await open({ agencyOwner: true });
  await skip();
  await waitFor(() => expect(mockReset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Tabs' }] }));
  expect(welcomeTarget({ ...base, manager: true }, false, 3)).toBe('Tabs');
  expect(welcomeTarget(base, true, 0)).toBe('Tabs');
  expect(welcomeTarget({ ...base, teamLead: true }, false, 0)).toBe('Tabs');
});

test('data entry goes to Add unit', async () => {
  await open({ dataEntry: true });
  await skip();
  await waitFor(() => expect(mockReset).toHaveBeenCalledWith({ index: 1, routes: [{ name: 'Tabs' }, { name: 'AddUnit' }] }));
});

test('a second tap while finishing does nothing more', async () => {
  await open({});
  await act(async () => { await fireEvent.press(screen.getByTestId('welcome-skip')); await fireEvent.press(screen.getByTestId('welcome-skip')); });
  await waitFor(() => expect(mockReset).toHaveBeenCalledTimes(1));
});
