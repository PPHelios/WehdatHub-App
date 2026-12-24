import React from 'react';
import { NativeModules, Platform, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import type { ApiBroker, ApiViewing } from '@wehdathub/shared';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { NextShowing } from '../src/components/NextShowing';
import { pickNext, restoreNextShowing, setNextShowing } from '../src/nextShowing';
import { screenFor } from '../src/push';

const NOW = Date.parse('2026-12-24T12:00:00Z');
const MIN = 60_000;
const at = (min: number, more: Partial<ApiViewing> = {}) => ({ id: `v${min}`, startsAt: new Date(NOW + min * MIN).toISOString(), place: 'Mivida gate', status: 'confirmed', leadRef: 'L-101', leadName: 'Mona Client', unitCode: 'HP301', ...more }) as ApiViewing;
const os = Platform.OS;
const put = notifee.displayNotification as jest.Mock;
const plan = notifee.createTriggerNotification as jest.Mock;

beforeEach(async () => {
  Platform.OS = 'android';
  await setNextShowing(null, NOW);
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
afterAll(() => { Platform.OS = os; });

test('the nearest showing is picked, one that started stays for an hour, and nothing when none is left', () => {
  expect(pickNext([at(300), at(90)], 'en', NOW)?.id).toBe('v90');
  expect(pickNext([at(-30), at(90)], 'en', NOW)?.id).toBe('v-30');
  expect(pickNext([at(-61)], 'en', NOW)).toBeNull();
});

test('it can be read on a locked phone: the place and unit, never the client', () => {
  const s = pickNext([at(90)], 'en', NOW)!;
  expect(s.title).toMatch(/^Next showing · 3:30/);
  expect(s.detail).toBe('Mivida gate · HP301');
  expect(JSON.stringify(s)).not.toContain('Mona');
  expect(pickNext([at(90)], 'ar', NOW)?.title).toMatch(/^المعاينة الجاية · 3:30/);
});

test('a team lead gets a countdown for their own showings only', () => {
  const mine = [{ at: at(200).startsAt, kind: 'showing' as const, leadRef: 'L-202', leadName: null }];
  expect(pickNext([at(90), at(200, { leadRef: 'L-202' })], 'en', NOW, mine)?.id).toBe('v200');
  expect(pickNext([at(90)], 'en', NOW, [])).toBeNull();
});

test('a press opens the lead', () => {
  expect(screenFor(pickNext([at(90)], 'en', NOW)!.url)).toEqual({ name: 'Lead', params: { ref: 'L-101' } });
  expect(screenFor('wehdathub://share')).toBeNull();
});

test('Android: within two hours it stands now, counting down, and closes an hour after the start', async () => {
  await setNextShowing(pickNext([at(90)], 'en', NOW), NOW);
  expect(plan).not.toHaveBeenCalled();
  expect(put.mock.calls[0][0].android).toMatchObject({ ongoing: true, showChronometer: true, chronometerDirection: 'down', timestamp: NOW + 90 * MIN, timeoutAfter: 150 * MIN });
});

test('Android: a later one is planned for two hours before, and moving it replaces the plan', async () => {
  await setNextShowing(pickNext([at(300)], 'en', NOW), NOW);
  expect(put).not.toHaveBeenCalled();
  expect(plan.mock.calls[0][1]).toEqual({ type: 0, timestamp: NOW + 180 * MIN });
  await setNextShowing(pickNext([at(300)], 'en', NOW), NOW);
  expect(plan).toHaveBeenCalledTimes(1);
  await setNextShowing(pickNext([at(360, { id: 'v300' })], 'en', NOW), NOW);
  expect(notifee.cancelNotification).toHaveBeenLastCalledWith('next-showing');
  expect(plan).toHaveBeenCalledTimes(2);
});

test('Android: with alerts off nothing is shown, and it is tried again later', async () => {
  (notifee.getNotificationSettings as jest.Mock).mockResolvedValueOnce({ authorizationStatus: 0 });
  await setNextShowing(pickNext([at(90)], 'en', NOW), NOW);
  expect(put).not.toHaveBeenCalled();
  await setNextShowing(pickNext([at(90)], 'en', NOW), NOW);
  expect(put).toHaveBeenCalledTimes(1);
});

test('Android: clearing the tray keeps the countdown, signing out takes it away', async () => {
  await setNextShowing(pickNext([at(90)], 'en', NOW), NOW);
  await restoreNextShowing(NOW);
  expect(put).toHaveBeenCalledTimes(2);
  await setNextShowing(null, NOW);
  await restoreNextShowing(NOW);
  expect(put).toHaveBeenCalledTimes(2);
});

test('iPhone: the showing goes to the Dynamic Island with the time it opens', async () => {
  Platform.OS = 'ios';
  const show = jest.fn().mockResolvedValue(true);
  const end = jest.fn().mockResolvedValue(undefined);
  (NativeModules as Record<string, unknown>).NextShowing = { show, end };
  await setNextShowing(pickNext([at(300)], 'en', NOW), NOW);
  expect(show).toHaveBeenCalledWith(expect.objectContaining({ startsAt: NOW + 300 * MIN, opensAt: NOW + 180 * MIN, detail: 'Mivida gate · HP301' }));
  await setNextShowing(null, NOW);
  expect(end).toHaveBeenCalledTimes(1);
  delete (NativeModules as Record<string, unknown>).NextShowing;
});

test('iPhone: asked too early, it is asked again at the next refresh', async () => {
  Platform.OS = 'ios';
  const show = jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  (NativeModules as Record<string, unknown>).NextShowing = { show, end: jest.fn().mockResolvedValue(undefined) };
  await setNextShowing(pickNext([at(300)], 'en', NOW), NOW);
  await setNextShowing(pickNext([at(300)], 'en', NOW), NOW);
  await setNextShowing(pickNext([at(300)], 'en', NOW), NOW);
  expect(show).toHaveBeenCalledTimes(2);
  delete (NativeModules as Record<string, unknown>).NextShowing;
});

test('it follows the signed-in person\'s list and refreshes when a showing changes', async () => {
  useAuth.setState({ status: 'signedIn', broker: { id: 'b', name: 'Sara', role: 'broker', lang: 'en' } as ApiBroker });
  const soon = { ...at(0), startsAt: new Date(Date.now() + 60 * MIN).toISOString() };
  const list = jest.spyOn(api, 'viewings').mockResolvedValue({ items: [soon] } as never);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = await render(<QueryClientProvider client={qc}><NextShowing /><Text>x</Text></QueryClientProvider>);
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  list.mockResolvedValue({ items: [] } as never);
  await qc.invalidateQueries({ queryKey: ['viewings'] });
  await waitFor(() => expect(notifee.cancelNotification).toHaveBeenCalledTimes(2));
  await view.unmount();
  qc.clear();
});
