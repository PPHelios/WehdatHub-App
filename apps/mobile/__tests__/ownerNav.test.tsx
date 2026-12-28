import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ApiBroker } from '@wehdathub/shared';
import { useAuth } from '../src/auth';
import { navigationRef, RootNavigation } from '../src/navigation';
import { openPlace } from '../src/ownerDash';
import { usePrefs } from '../src/prefs';
import { screenFor } from '../src/push';
import { openAssistant } from '../src/searchLink';

let mockOwner = true;
jest.mock('../src/rights', () => {
  const rights = { leads: true, addUnits: true, manager: false, agencyOwner: false, team: false };
  return {
    isSoloWorkspace: (ws?: { solo?: boolean; mode?: string } | null) => Boolean(ws?.solo || ws?.mode === 'solo'),
    useRightsState: () => ({ ready: true, nav: null, workspace: null, platformOwner: mockOwner, rights }),
    useRights: () => rights,
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaInsetsContext: require('react').createContext({ top: 0, bottom: 0, left: 0, right: 0 }), initialWindowMetrics: { frame: { x: 0, y: 0, width: 390, height: 834 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } } };
});
jest.mock('../src/components/NotificationBell', () => ({ NotificationBell: () => null, inboxUnreadOptions: { queryKey: ['unread'], queryFn: async () => ({}) } }));
for (const m of ['SearchScreen', 'LeadsScreen', 'MapScreen', 'UnitsScreen', 'TeamScreen', 'OwnersScreen', 'LoginScreen']) {
  jest.mock(`../src/screens/${m}`, () => new Proxy({}, { get: () => () => null }));
}
jest.mock('../src/screens/MoreScreens', () => ({ PlanScreen: () => null }));
jest.mock('../src/screens/InsightsScreens', () => ({ DashboardScreen: () => null }));
const mockCalls: string[] = [];
jest.mock('../src/api', () => ({ api: new Proxy({}, { get: (_t, name: string) => async (...args: unknown[]) => { mockCalls.push([name, ...args.filter((a) => typeof a === 'string')].join(' ')); return new Promise(() => undefined); } }) }));

const openApp = async () => {
  await render(<QueryClientProvider client={new QueryClient()}><RootNavigation /></QueryClientProvider>);
  await screen.findByTestId('tab-bar');
};
const tabs = () => screen.getAllByTestId(/^tab-[A-Z]/).map((x) => x.props.testID);
const go = navigationRef.navigate as never;

beforeEach(async () => {
  mockOwner = true;
  mockCalls.length = 0;
  usePrefs.setState({ workAsBroker: false, loaded: true });
  await AsyncStorage.setItem('wehdathub.welcomeSeen:b', '1');
  useAuth.setState({ status: 'signedIn', broker: { id: 'b', name: 'Sara Ali', role: 'broker', lang: 'en' } as ApiBroker });
});

test('the platform owner opens on the owner tabs, and only the platform owner', async () => {
  await openApp();
  expect(tabs()).toEqual(['tab-OwnerToday', 'tab-OwnerAgencies', 'tab-OwnerMoney', 'tab-OwnerProblems', 'tab-OwnerMore']);
  expect(navigationRef.getCurrentRoute()?.name).toBe('OwnerToday');
  expect(screen.queryByTestId('header-quick-add')).toBeNull();
});

test('nobody else sees them, even with the switch left on by someone else', async () => {
  mockOwner = false;
  await openApp();
  expect(tabs().some((x) => x.includes('Owner') && x !== 'tab-Owners')).toBe(false);
  expect(screen.queryByTestId('more-owner-mode')).toBeNull();
  // A page above the tabs, opened by a link, says so and asks the server for nothing.
  await act(async () => openPlace(go, screenFor('/app/owner/agencies/a1')!));
  expect(await screen.findByTestId('owner-only')).toBeTruthy();
  expect(mockCalls.filter((c) => c.startsWith('platform'))).toEqual([]);
});

test('"Work as broker" shows the broker tabs from Search, is kept on the phone, and "Owner mode" goes back', async () => {
  await openApp();
  await fireEvent.press(screen.getByTestId('tab-OwnerMore'));
  await fireEvent.press(await screen.findByTestId('work-as-broker'));
  await waitFor(() => expect(tabs()).toContain('tab-Search'));
  expect(tabs()).not.toContain('tab-OwnerToday');
  expect(navigationRef.getCurrentRoute()?.name).toBe('Search');
  expect(JSON.parse((await AsyncStorage.getItem('wehdathub.prefs')) as string)).toMatchObject({ workAsBroker: true });
  // The app starts again: the choice is read back.
  usePrefs.setState({ workAsBroker: false, loaded: false });
  await act(async () => { await usePrefs.getState().load(); });
  expect(tabs()).toContain('tab-Search');

  await fireEvent.press(screen.getByTestId('tab-More'));
  await fireEvent.press(await screen.findByTestId('more-owner-mode'));
  await waitFor(() => expect(tabs()).toContain('tab-OwnerToday'));
  expect(navigationRef.getCurrentRoute()?.name).toBe('OwnerToday');
  expect(usePrefs.getState().workAsBroker).toBe(false);
});

test('neither set of tabs flashes before the saved choice is read', async () => {
  usePrefs.setState({ loaded: false });
  await render(<QueryClientProvider client={new QueryClient()}><RootNavigation /></QueryClientProvider>);
  await waitFor(() => expect(navigationRef.isReady()).toBe(true));
  expect(screen.queryByTestId('tab-bar')).toBeNull();
  await act(async () => usePrefs.setState({ loaded: true }));
  expect(await screen.findByTestId('tab-OwnerToday')).toBeTruthy();
});

test('an alert opens its owner page from broker mode, and from a page above the tabs without a second set of tabs', async () => {
  usePrefs.setState({ workAsBroker: true });
  await openApp();
  await act(async () => openPlace(go, screenFor('/app/owner?tab=reports')!));
  await waitFor(() => expect(navigationRef.getCurrentRoute()).toMatchObject({ name: 'OwnerProblems', params: { filter: 'reports' } }));
  expect(mockCalls).toContain('platformProblems open report');

  await act(async () => openPlace(go, screenFor('/app/owner/agencies/a1')!));
  expect(navigationRef.getCurrentRoute()).toMatchObject({ name: 'OwnerAgency', params: { id: 'a1' } });
  await act(async () => openPlace(go, screenFor('/app/owner?tab=money')!));
  expect(navigationRef.getCurrentRoute()?.name).toBe('OwnerMoney');
  expect(navigationRef.getRootState()!.routes.map((r) => r.name)).toEqual(['Tabs']);
});

test('a link to the assistant from owner mode brings the Search tab back', async () => {
  await openApp();
  await act(async () => openAssistant(navigationRef as never));
  await waitFor(() => expect(navigationRef.getCurrentRoute()?.name).toBe('Search'));
});
