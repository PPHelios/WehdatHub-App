import React from 'react';
import { Linking, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import { QueryClient } from '@tanstack/react-query';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { SampleFrame } from '../src/components/SampleBar';
import { useToastStore } from '../src/components/Toast';
import { clearDraft, loadDraft, saveDraft } from '../src/draft';
import { authHeaders, enterSample, leaveSample, sampleStop, startSample } from '../src/sample';
import Share from 'react-native-share';
import { sharePhotos } from '../src/sharePhotos';

jest.mock('../src/analytics', () => ({ track: jest.fn() }));
// The API client keeps the fetch it finds when it is built, so the fake one is put in place first.
const mockFetch = jest.fn();
jest.mock('../src/config', () => {
  globalThis.fetch = ((...a: unknown[]) => mockFetch(...a)) as typeof fetch;
  return jest.requireActual('../src/config');
});

const real = { id: 'b1', name: 'Real', role: 'owner', lang: 'en' };
const sample = { id: 's1', name: 'Real', role: 'owner', lang: 'en' };
const me = { broker: sample, agency: { name: 'Sample office' }, sample: { on: true, available: true }, tour: [] };
const answer = (status: number, body: unknown) => Promise.resolve({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response);
const sent: { url: string; headers: Record<string, string> }[] = [];
let meStatus = 200;
const openURL = jest.fn(async (_url: string) => undefined);

beforeAll(() => {
  Linking.openURL = openURL as unknown as typeof Linking.openURL;
  startSample(new QueryClient());
  startSample(new QueryClient()); // safe to repeat
});

beforeEach(async () => {
  jest.clearAllMocks();
  mockFetch.mockImplementation((url: string, init: { headers: Record<string, string> }) => {
    sent.push({ url: String(url), headers: init.headers });
    if (init.headers['X-Sample-Office'] && !String(url).endsWith('/me')) return answer(403, { error: 'sample_view', message: 'Looking only.' });
    return answer(meStatus, meStatus === 200 ? me : { error: 'sample_unavailable' });
  });
  await AsyncStorage.clear();
  sent.length = 0;
  meStatus = 200;
  useToastStore.setState({ text: null });
  useAuth.setState({ status: 'signedIn', token: 't', broker: real as never, agencyName: 'Mine', own: null });
});

test('going in shows the sample person and marks the calls; coming out restores the real one; nothing is saved', async () => {
  expect(await enterSample()).toBe(true);
  expect(useAuth.getState()).toMatchObject({ broker: { id: 's1' }, agencyName: 'Sample office', own: { broker: { id: 'b1' }, agencyName: 'Mine' } });
  expect(sent[0].headers['X-Sample-Office']).toBe('1');
  expect(authHeaders('t')).toEqual({ Authorization: 'Bearer t', 'X-Sample-Office': '1' });
  leaveSample();
  expect(useAuth.getState()).toMatchObject({ broker: { id: 'b1' }, agencyName: 'Mine', own: null });
  expect(authHeaders('t')).toEqual({ Authorization: 'Bearer t' });
  await api.me();
  expect(sent[1].headers['X-Sample-Office']).toBeUndefined();
  expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
});

test('an office that cannot open leaves the real account in place and says why', async () => {
  meStatus = 409;
  expect(await enterSample()).toBe(false);
  expect(useAuth.getState()).toMatchObject({ broker: { id: 'b1' }, agencyName: 'Mine', own: null });
  expect(useToastStore.getState().text).toBe('The sample office isn’t available right now. Try again later.');
});

test('nothing reaches a real person from inside, and a refused save says the server’s words', async () => {
  await enterSample();
  await Linking.openURL('tel:+201400000000');
  await Linking.openURL('https://wa.me/201400000000');
  expect(openURL).not.toHaveBeenCalled();
  expect(sampleStop()).toBe(true);
  expect(await sharePhotos(['https://x/1.jpg'], 'hi', 'unit_share')).toBe('cancelled');
  expect(Share.open).not.toHaveBeenCalled();
  await Linking.openURL('https://maps.google.com/?q=1,2');
  expect(openURL).toHaveBeenCalledTimes(1);
  await expect(api.setLang('ar')).rejects.toBeTruthy();
  expect(useToastStore.getState().text).toBe('Looking only.');
  leaveSample();
  await Linking.openURL('tel:+201400000000');
  expect(openURL).toHaveBeenCalledTimes(2);
  expect(sampleStop()).toBe(false);
});

test("the person's own unsaved unit is neither shown nor changed inside, and signing out still clears it", async () => {
  const mine = { fields: { price: '5' }, photos: [], describe: 'mine' };
  await saveDraft(mine as never);
  await enterSample();
  expect(await loadDraft()).toBeNull();
  await saveDraft({ ...mine, describe: 'sample' } as never);
  await clearDraft();
  leaveSample();
  expect((await loadDraft())?.describe).toBe('mine');
  await enterSample();
  await act(async () => { await useAuth.getState().signOut(); });
  expect(useAuth.getState().own).toBeNull();
  expect(await loadDraft()).toBeNull();
});

test('sample office persists across app restart until left', async () => {
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({
    username: 'session',
    password: JSON.stringify({ token: 't', broker: real, agencyName: 'Mine' }),
  });
  expect(await enterSample()).toBe(true);
  // Simulate app restart: clear in-memory state and restore.
  useAuth.setState({ status: 'loading', token: null, broker: null, agencyName: null, own: null });
  await useAuth.getState().restore();
  expect(useAuth.getState()).toMatchObject({
    status: 'signedIn',
    broker: { id: 's1' },
    agencyName: 'Sample office',
    own: { broker: { id: 'b1' }, agencyName: 'Mine' },
  });
  // Leaving clears persistence so next restart opens real account.
  leaveSample();
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValueOnce({
    username: 'session',
    password: JSON.stringify({ token: 't', broker: real, agencyName: 'Mine' }),
  });
  useAuth.setState({ status: 'loading', token: null, broker: null, agencyName: null, own: null });
  await useAuth.getState().restore();
  expect(useAuth.getState()).toMatchObject({
    status: 'signedIn',
    broker: { id: 'b1' },
    agencyName: 'Mine',
    own: null,
  });
});

test('every page inside carries the bar, and its button goes back', async () => {
  await render(<SampleFrame topInset><Text>page</Text></SampleFrame>);
  expect(screen.queryByTestId('sample-bar')).toBeNull();
  await act(async () => { await enterSample(); });
  expect(screen.getByText('You are looking around a sample office')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sample-leave'));
  expect(screen.queryByTestId('sample-bar')).toBeNull();
  expect(useAuth.getState().broker?.id).toBe('b1');
});
