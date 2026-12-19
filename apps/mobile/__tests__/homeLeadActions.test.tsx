import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeLeadActions } from '../src/components/HomeLeadActions';
import { api } from '../src/api';
import { toast } from '../src/components/Toast';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { distributeUnassigned: jest.fn(), nudgeOverdueBrokers: jest.fn(), config: jest.fn() } }));
jest.mock('../src/usage', () => ({ usage: jest.fn(), ToastHost: () => null }));
jest.mock('../src/components/Toast', () => ({ toast: jest.fn(), ToastHost: () => null }));
jest.mock('../src/haptics', () => ({ sent: jest.fn(), failed: jest.fn(), tick: jest.fn(), ToastHost: () => null }));

const m = api as unknown as Record<string, jest.Mock>;
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const unassigned = (count: number) => ({
  id: 'unassigned', count, canAssign: true, canNudge: false,
  lead: { ref: 'L-1', version: 1, assigneeId: null, recommendedBroker: null, lastAutoReminderAt: null },
}) as never;
const overdue = (count: number) => ({
  id: 'overdue', count, canAssign: false, canNudge: true,
  lead: { ref: 'L-2', version: 1, assigneeId: 'b1', recommendedBroker: null, lastAutoReminderAt: null },
}) as never;

beforeEach(() => {
  jest.clearAllMocks();
  m.config.mockResolvedValue({ minAppVersion: '0.0.0', storeUrl: { android: null, ios: null }, distributeBatch: 100 });
});

test('distribute asks first, then runs once confirmed and says how many moved', async () => {
  m.distributeUnassigned.mockResolvedValue({ assigned: 3 });
  await wrap(<HomeLeadActions p={unassigned(3)} lang="en" />);
  fireEvent.press(await screen.findByTestId('unassigned-distribute'));
  await screen.findByTestId('unassigned-distribute-confirm');
  expect(m.distributeUnassigned).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('unassigned-distribute-confirm'));
  await waitFor(() => expect(m.distributeUnassigned).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Distributed 3 leads'));
});

test('distribute with nothing to move says so, not "0 leads"', async () => {
  m.distributeUnassigned.mockResolvedValue({ assigned: 0 });
  await wrap(<HomeLeadActions p={unassigned(2)} lang="en" />);
  fireEvent.press(await screen.findByTestId('unassigned-distribute'));
  fireEvent.press(await screen.findByTestId('unassigned-distribute-confirm'));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('No unassigned leads right now.'));
});

test('nudge all asks first, then reports nudged and skipped brokers', async () => {
  m.nudgeOverdueBrokers.mockResolvedValue({ nudged: 2, skipped: 1, totalBrokers: 3, capped: false });
  await wrap(<HomeLeadActions p={overdue(3)} lang="en" />);
  fireEvent.press(await screen.findByTestId('overdue-nudge-all'));
  expect(m.nudgeOverdueBrokers).not.toHaveBeenCalled();
  fireEvent.press(await screen.findByTestId('overdue-nudge-all-confirm'));
  await waitFor(() => expect(m.nudgeOverdueBrokers).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Nudged 2 broker(s). 1 were already nudged in the last 2 hours.'));
});

test('the distribute confirm never promises more than one press moves', async () => {
  await wrap(<HomeLeadActions p={unassigned(250)} lang="en" />);
  fireEvent.press(await screen.findByTestId('unassigned-distribute'));
  expect(await screen.findByText(/^100 leads will be spread/)).toBeTruthy();
});

test('a single reminder identifies the broker and lead before sending', async () => {
  const result = await wrap(<HomeLeadActions stacked lang="en" p={{
    id: 'waiting-over-1h', count: 15, urgency: 'high', action: { kind: 'queue', queue: 'waiting-over-1h' },
    canNudge: true, lead: { ref: 'L-7', assigneeId: 'b1' }, byBroker: [{ id: 'b1', name: 'Sara', count: 2 }],
  }} />);
  expect(screen.getByText('Sara · L-7')).toBeTruthy();
  await result.unmount();
});
