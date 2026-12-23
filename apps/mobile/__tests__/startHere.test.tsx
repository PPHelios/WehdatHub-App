import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StartItem } from '@wehdathub/shared';
import { StartHere } from '../src/components/StartHere';
import { useToastStore } from '../src/components/Toast';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/api', () => ({ api: { leadContacted: jest.fn().mockResolvedValue({ undoEventId: '9' }), completeLeadFollowUp: jest.fn().mockResolvedValue({ undoEventId: '8' }), undoLeadAction: jest.fn().mockResolvedValue({}) } }));

const row = (n: number, over: Partial<StartItem> = {}): StartItem => ({ id: `new:L-${n}`, kind: 'new', ref: `L-${n}`, version: 3, name: `Lead ${n}`, phone: '201012345678', reason: 'New lead', tone: 'warn', action: 'call', actionLabel: 'Call', done: 'contacted', ...over });
const show = (items: StartItem[], kind: 'people' | 'brokers' = 'people') => render(<QueryClientProvider client={new QueryClient()}><StartHere start={{ kind, summary: '2 new', items, more: 0 }} lang="en" /></QueryClientProvider>);
beforeEach(() => jest.clearAllMocks());

test('numbered rows with a summary; a row opens for what else is due and the other steps', async () => {
  const r = await show([row(1, { details: ['Not contacted yet'] }), row(2)]);
  expect(r.getByText('2 new')).toBeTruthy();
  expect(r.queryByText('Not contacted yet')).toBeNull();
  await act(async () => { fireEvent.press(r.getByTestId('start-new:L-1')); });
  expect(r.getByText('Not contacted yet')).toBeTruthy();
  await act(async () => { fireEvent.press(r.getByTestId('start-open')); });
  expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-1' });
  await r.unmount();
});

test('an opened row is handed to the page once it has its full height', async () => {
  jest.useFakeTimers();
  const onOpened = jest.fn();
  const r = await render(<QueryClientProvider client={new QueryClient()}><StartHere start={{ kind: 'people', summary: '', items: [row(1)], more: 0 }} lang="en" onOpened={onOpened} /></QueryClientProvider>);
  await act(async () => { fireEvent.press(r.getByTestId('start-new:L-1')); });
  expect(onOpened).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(onOpened).toHaveBeenCalledTimes(1);
  await r.unmount();
  jest.useRealTimers();
});

test('Call dials, asks once the person is back, saves, and Undo puts it back', async () => {
  let onChange: ((s: string) => void) | undefined;
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => { onChange = fn; return { remove: jest.fn() }; }) as never);
  const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const r = await show([row(1)]);
  await act(async () => { fireEvent.press(r.getByTestId('start-go-new:L-1')); });
  expect(dial).toHaveBeenCalledWith('tel:+201012345678');
  expect(r.queryByTestId('start-done')).toBeNull();
  await act(async () => { onChange?.('active'); });
  await act(async () => { fireEvent.press(r.getByTestId('start-done')); });
  expect(api.leadContacted).toHaveBeenCalledWith('L-1', 3, undefined);
  await act(async () => { useToastStore.getState().action?.onPress(); });
  expect(api.undoLeadAction).toHaveBeenCalledWith('L-1', '9');
  spy.mockRestore();
  await r.unmount();
});

test('each other button opens its place', async () => {
  const r = await show([
    row(1, { id: 's', kind: 'late_showing', action: 'result', actionLabel: 'Record result', done: null }),
    row(2, { id: 'b', kind: 'broker', ref: undefined, phone: null, broker: 'b2', name: 'Sara', action: 'reassign', actionLabel: 'Reassign', done: null }),
    row(3, { id: 'review', kind: 'review', ref: undefined, phone: null, action: 'review', actionLabel: 'Review', done: null }),
  ]);
  for (const id of ['s', 'b', 'review']) await act(async () => { fireEvent.press(r.getByTestId(`start-go-${id}`)); });
  expect(mockNavigate.mock.calls).toEqual([['Lead', { ref: 'L-1' }], ['LeadsList', { tab: 'overdue_calls', broker: 'b2', label: 'Sara' }], ['ReviewList']]);
  await r.unmount();
});
