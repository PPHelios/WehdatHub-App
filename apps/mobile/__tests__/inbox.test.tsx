import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InboxScreen } from '../src/screens/InboxScreen';
import notifee from '@notifee/react-native';
import { api } from '../src/api';
import { currentLang } from '../src/auth';
import { t } from '../src/i18n';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { notificationsInbox: jest.fn(), notificationRead: jest.fn(), notificationDelete: jest.fn(), notificationsReadAll: jest.fn(), notificationsDeleteAll: jest.fn(), postponeLeadFollowUp: jest.fn(), completeLeadFollowUp: jest.fn(), lead: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const item = { id: 'n1', kind: 'match', title: 'New match', body: 'A-1', url: null, created_at: '2026-11-14T10:00:00Z', read: false };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><InboxScreen /></QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  m.notificationsInbox.mockResolvedValue({ items: [item], page: 1, more: false, unread: 1 });
});

test('the inbox lists notifications and deletes one', async () => {
  m.notificationDelete.mockResolvedValue({ ok: true, unread: 0 });
  await wrap();
  await waitFor(() => expect(screen.getByText('New match')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('inbox-delete-n1'));
  await waitFor(() => expect(m.notificationDelete).toHaveBeenCalledWith('n1'));
});

test('an empty inbox says so', async () => {
  m.notificationsInbox.mockResolvedValue({ items: [], page: 1, more: false, unread: 0 });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('inbox-empty')).toBeTruthy());
  await waitFor(() => expect(notifee.cancelAllNotifications).toHaveBeenCalled());
  expect(notifee.setBadgeCount).toHaveBeenCalledWith(0);
});

test('a failed next page keeps the first page and can retry the same page', async () => {
  m.notificationsInbox.mockResolvedValueOnce({ items: [item], page: 1, more: true, unread: 1 })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [{ ...item, id: 'n2', title: 'Older match' }], page: 2, more: false, unread: 1 });
  await wrap();
  await screen.findByText('New match');
  await fireEvent(screen.getByTestId('inbox-list'), 'onEndReached');
  const retry = await screen.findByRole('button', { name: t(currentLang(), 'retry') });
  expect(screen.getByText('New match')).toBeTruthy();
  await fireEvent.press(retry);
  await screen.findByText('Older match');
  expect(m.notificationsInbox.mock.calls).toEqual([[1], [2], [2]]);
});

test('an alert with a lead link can be opened from its card', async () => {
  m.notificationsInbox.mockResolvedValue({ items: [{ ...item, url: '/app/leads/L-0042' }], page: 1, more: false, unread: 1 });
  m.notificationRead.mockResolvedValue({ ok: true });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('inbox-open-n1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('inbox-open-n1'));
  expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-0042' });
});

test('a follow-up alert has Done and Postpone buttons that act on the lead', async () => {
  const targetAt = '2026-11-15T10:00:00.000Z';
  m.notificationsInbox.mockResolvedValue({ items: [{ ...item, followUpRef: 'L-0001', targetKind: 'call', targetAt, targetEventId: '42' }], page: 1, more: false, unread: 1 });
  m.notificationRead.mockResolvedValue({ ok: true });
  m.postponeLeadFollowUp.mockResolvedValue({ lead: {} });
  m.lead.mockResolvedValue({ lead: { version: 7 }, timeline: [] });
  m.completeLeadFollowUp.mockResolvedValue({ lead: {} });
  await wrap();
  await fireEvent.press(await screen.findByTestId('inbox-fu-postpone-n1'));
  await waitFor(() => expect(m.postponeLeadFollowUp).toHaveBeenCalledWith('L-0001', undefined, { at: targetAt, kind: 'call', eventId: '42' }));
  await fireEvent.press(screen.getByTestId('inbox-fu-done-n1'));
  await waitFor(() => expect(m.completeLeadFollowUp).toHaveBeenCalledWith('L-0001', 7, undefined, undefined, undefined, { at: targetAt, kind: 'call', eventId: '42' }));
});

test('the inbox links to alert settings', async () => {
  await wrap();
  await fireEvent.press(await screen.findByTestId('inbox-settings'));
  expect(mockNavigate).toHaveBeenCalledWith('Notifications');
});
