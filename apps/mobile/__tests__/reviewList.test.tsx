import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiClientError } from '@wehdathub/shared';
import { ReviewListScreen } from '../src/screens/ReviewListScreen';
import { useToastStore } from '../src/components/Toast';
import { keepShare, shareJob } from '../src/reviewShare';
import { uploadPhoto } from '../src/photoUpload';
import { api } from '../src/api';

const mockNav = { navigate: jest.fn(), replace: jest.fn(), setParams: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
let mockParams: unknown;
let mockRights: Record<string, boolean>;
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useRoute: () => ({ params: mockParams }) }));
jest.mock('../src/rights', () => ({ useRights: () => mockRights }));
jest.mock('../src/photoUpload', () => ({ uploadPhoto: jest.fn() }));
jest.mock('../src/compress', () => ({ ...jest.requireActual('../src/compress'), compressAhead: (f: unknown[]) => f.map((x) => Promise.resolve(x)) }));
jest.mock('../src/api', () => ({ api: { reviewList: jest.fn(), reviewAdd: jest.fn(), reviewMove: jest.fn(), reviewRemove: jest.fn(), reviewRestore: jest.fn(), photoUploadLinks: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const send = uploadPhoto as jest.Mock;

const photo = (key: string) => ({ key, url: `https://s.test/${key}.jpg`, thumb: null });
const A = { id: 'a', source: 'app', text: 'شقة 150م', createdAt: '2026-12-23T10:00:00Z', photos: [photo('k1'), photo('k2')] };
const B = { id: 'b', source: 'app', text: '', createdAt: '2026-12-23T09:00:00Z', photos: [photo('k3')] };
const files = (n: number) => Array.from({ length: n }, (_, i) => ({ uri: `file://${i}`, name: `${i}.jpg`, type: 'image/jpeg' }));
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 740 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ReviewListScreen /></SafeAreaProvider></QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  mockRights = { addUnits: true, dataEntry: false };
  m.reviewList.mockResolvedValue({ items: [A, B] });
  m.reviewAdd.mockResolvedValue({ id: 'n' });
  let k = 0;
  m.photoUploadLinks.mockImplementation(async (n: number) => ({ uploads: Array.from({ length: n }, () => ({ key: `up${k++}`, upload_url: 'u', thumb_upload_url: null })) }));
  send.mockResolvedValue(undefined);
});

test('an item opens as a unit with its text and photos, or as a lead with its text', async () => {
  await wrap();
  await fireEvent.press(await screen.findByTestId('review-unit-a'));
  expect(mockNav.navigate).toHaveBeenCalledWith('AddUnit', expect.objectContaining({ fresh: true, reviewItem: 'a', text: 'شقة 150م', photos: [expect.objectContaining({ key: 'k1' }), expect.objectContaining({ key: 'k2' })] }));
  await fireEvent.press(screen.getByTestId('review-lead-a'));
  expect(mockNav.navigate).toHaveBeenCalledWith('NewLead', { paste: 'شقة 150م', reviewItem: 'a' });
  expect(screen.queryByTestId('review-lead-b')).toBeNull();
});

test('the number to forward to shows only while the server gives one, with copy and rules hint', async () => {
  await wrap();
  await screen.findByTestId('review-unit-a');
  expect(screen.queryByTestId('review-forward')).toBeNull();
  await screen.unmount();
  m.reviewList.mockResolvedValue({ items: [], forwardTo: '+201099990000' });
  await wrap();
  expect(await screen.findByTestId('review-forward')).toHaveTextContent(/\+201099990000/);
  expect(screen.getByTestId('review-forward-copy')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('review-forward-rules'));
  expect(await screen.findByTestId('review-rules-sheet')).toBeTruthy();
});

test('data entry gets no lead button', async () => {
  mockRights = { addUnits: true, dataEntry: true };
  await wrap();
  await screen.findByTestId('review-unit-a');
  expect(screen.queryByTestId('review-lead-a')).toBeNull();
});

test('removing offers Undo, which puts it back', async () => {
  m.reviewRemove.mockResolvedValue({ id: 'a' });
  m.reviewRestore.mockResolvedValue({ id: 'a' });
  await wrap();
  await fireEvent.press(await screen.findByTestId('review-remove-a'));
  await waitFor(() => expect(useToastStore.getState().action).toBeTruthy());
  useToastStore.getState().action!.onPress();
  await waitFor(() => expect(m.reviewRestore).toHaveBeenCalledWith('a'));
});

test('picked photos go to a new item, and everything can be merged into another', async () => {
  m.reviewMove.mockResolvedValue({ id: 'n' });
  await wrap();
  await fireEvent.press(await screen.findByTestId('review-split-a'));
  await fireEvent.press(await screen.findByTestId('review-pick-1'));
  await fireEvent.press(screen.getByTestId('review-move-send'));
  await waitFor(() => expect(m.reviewMove).toHaveBeenCalledWith('a', { photoKeys: ['k2'], text: false, to: undefined }));
  await fireEvent.press(screen.getByTestId('review-split-b'));
  await fireEvent.press(await screen.findByTestId('review-merge'));
  await waitFor(() => expect(m.reviewMove).toHaveBeenCalledWith('b', { all: true, to: 'a' }));
});

test('a share asks first; Save for later sends it and stays on the list', async () => {
  mockParams = { share: { text: 'شقة', photos: files(2) } };
  await wrap();
  await fireEvent.press(await screen.findByTestId('share-keep'));
  await waitFor(() => expect(m.reviewAdd).toHaveBeenCalledWith({ text: 'شقة', photoKeys: ['up0', 'up1'], shareKey: expect.any(String) }));
  expect(mockNav.goBack).not.toHaveBeenCalled();
});

test('a share can open as a unit or a lead at once, and closing the question drops it', async () => {
  const share = { text: 'شقة', photos: files(1) };
  mockParams = { share };
  await wrap();
  await fireEvent.press(await screen.findByTestId('share-unit'));
  expect(mockNav.replace).toHaveBeenCalledWith('AddUnit', share);
  expect(m.reviewAdd).not.toHaveBeenCalled();
});

test('closing the question goes back', async () => {
  mockParams = { share: { text: 'شقة' } };
  await wrap();
  await fireEvent.press(await screen.findByTestId('share-ask-cancel'));
  expect(mockNav.goBack).toHaveBeenCalled();
});

test('a retry after a failed photo sends only what is left, with the same key', async () => {
  const job = shareJob({ photos: files(3) });
  send.mockImplementationOnce(async () => undefined).mockImplementationOnce(async () => undefined).mockRejectedValueOnce(new Error('upload_network'));
  await expect(keepShare(job, () => undefined)).rejects.toThrow('upload_network');
  await new Promise<void>((r) => { setTimeout(r, 0); });
  expect(m.reviewAdd).not.toHaveBeenCalled();
  await keepShare(job, () => undefined);
  expect(m.photoUploadLinks).toHaveBeenLastCalledWith(1);
  expect(m.reviewAdd).toHaveBeenCalledTimes(1);
  expect(m.reviewAdd).toHaveBeenCalledWith({ text: undefined, photoKeys: ['up0', 'up1', 'up3'], shareKey: job.parts[0].shareKey });
});

test('more than 15 photos become more than one item, the message with the first; lost photos are sent again', async () => {
  const job = shareJob({ text: 'كمبوند', photos: files(20) });
  expect(job.parts.map((p) => [p.photos.length, p.text])).toEqual([[15, 'كمبوند'], [5, undefined]]);
  m.reviewAdd.mockRejectedValueOnce(new ApiClientError(422, 'photo_missing', null, { error: 'photo_missing' }));
  await expect(keepShare(job, () => undefined)).rejects.toThrow();
  await keepShare(job, () => undefined);
  expect(m.photoUploadLinks.mock.calls.map((c) => c[0])).toEqual([15, 15, 5]);
});

test('tabs by suggested type, the likely button first, and import for those who have it', async () => {
  mockRights = { addUnits: true, dataEntry: false, manager: true };
  m.reviewList.mockResolvedValue({ forwardTo: '+201099990000', forwardMax: 20, items: [{ ...A, kind: 'unit' }, { ...A, id: 'c', text: 'عميل', kind: 'lead' }] });
  await wrap();
  await fireEvent.press(await screen.findByTestId('review-tab-lead'));
  expect(screen.queryByTestId('review-a')).toBeNull();
  expect(screen.getByTestId('review-c')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('review-import'));
  expect(mockNav.navigate).toHaveBeenCalledWith('WhatsAppImport');
});

test('data entry has no Clients tab, and a broker has no import button', async () => {
  mockRights = { addUnits: true, dataEntry: true, manager: false };
  m.reviewList.mockResolvedValue({ forwardTo: '+201099990000', items: [{ ...A, kind: 'lead' }] });
  const r = await wrap();
  await screen.findByTestId('review-tab-unsure');
  expect(screen.queryByTestId('review-tab-lead')).toBeNull();
  await r.unmount();
  mockRights = { addUnits: true, dataEntry: false, manager: false };
  await wrap();
  await screen.findByTestId('review-tab-lead');
  expect(screen.queryByTestId('review-import')).toBeNull();
});
