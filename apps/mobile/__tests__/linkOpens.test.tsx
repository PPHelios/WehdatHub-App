import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { InboxScreen } from '../src/screens/InboxScreen';
import { LinksScreen } from '../src/screens/DealsScreens';
import { api } from '../src/api';

const mockNavigate = jest.fn();
const mockRoute = { params: undefined as { focus: string } | undefined };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useRoute: () => mockRoute }));
jest.mock('../src/api', () => ({ api: { sentLinkHistory: jest.fn(), linkOpens: jest.fn(), revokeLink: jest.fn(), recentComparisons: jest.fn(), notificationsInbox: jest.fn(), notificationRead: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const HASH = 'a'.repeat(64);

test('an opened link lists every open with its time and device', async () => {
  m.sentLinkHistory.mockResolvedValue({ rows: [
    { token_hash: HASH, unit_code: 'A-1', open_count: 3, devices: 2, created_at: '2026-11-27T09:00:00Z', last_opened_at: '2026-11-28T09:00:00Z' },
    { token_hash: 'b'.repeat(64), unit_code: 'B-2', open_count: 0, devices: 0, created_at: '2026-11-27T09:00:00Z' },
  ], total: 2, pages: 1, page: 0 });
  m.linkOpens.mockResolvedValue({ opens: [
    { at: '2026-11-28T09:00:00Z', device: 'iphone', visitor: 1 },
    { at: '2026-11-28T08:00:00Z', device: 'android', visitor: 2 },
    { at: '2026-11-28T07:00:00Z', device: 'iphone', visitor: 1 },
  ] });
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LinksScreen /></QueryClientProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  await waitFor(() => expect(screen.getAllByTestId('link-row')).toHaveLength(2));
  // Only the opened link offers the details.
  expect(screen.getAllByText(/Every open|كل مرة اتفتح فيها/)).toHaveLength(1);
  await fireEvent.press(screen.getByText(/Every open|كل مرة اتفتح فيها/));
  await waitFor(() => expect(screen.getAllByTestId('link-open')).toHaveLength(3));
  expect(m.linkOpens).toHaveBeenCalledWith(HASH, true);
  expect(screen.getAllByText(/(iPhone · device 1|آيفون · جهاز 1)/)).toHaveLength(2);
  expect(screen.getByText(/(Android · device 2|أندرويد · جهاز 2)/)).toBeTruthy();
});

test('a broker stops a link after one confirm; the list is reloaded', async () => {
  m.sentLinkHistory.mockResolvedValue({ rows: [{ token_hash: HASH, unit_code: 'A-1', open_count: 0, devices: 0, created_at: '2026-11-27T09:00:00Z' }], total: 1, pages: 1, page: 0 });
  m.revokeLink.mockResolvedValue({ ok: true });
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LinksScreen /></QueryClientProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  await waitFor(() => expect(screen.getByTestId('link-stop')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('link-stop'));
  expect(m.revokeLink).not.toHaveBeenCalled(); // one tap only asks
  await fireEvent.press(await screen.findByTestId('link-stop-confirm'));
  await waitFor(() => expect(m.revokeLink).toHaveBeenCalledWith(HASH));
  await waitFor(() => expect(m.sentLinkHistory.mock.calls.length).toBeGreaterThan(1));
});

test('an inbox alert opens the exact row independently of date and open filters', async () => {
  const focus = `unit:${HASH}`;
  m.notificationsInbox.mockResolvedValue({ items: [
    { id: '7', title: 'Opened link', read: false, url: `/app/links?focus=${encodeURIComponent(focus)}&days=7`, created_at: '2026-11-27T09:00:00Z' },
  ], unread: 1, page: 1, more: false });
  m.notificationRead.mockResolvedValue({ ok: true });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
    </SafeAreaInsetsContext.Provider>
  );
  const inbox = await render(<InboxScreen />, { wrapper });
  await fireEvent.press(await screen.findByTestId('inbox-open-7'));
  expect(m.notificationRead).toHaveBeenCalledWith('7');
  expect(mockNavigate).toHaveBeenCalledWith('Links', { focus });
  await inbox.unmount();

  mockRoute.params = { focus };
  m.sentLinkHistory.mockResolvedValue({ rows: [
    { kind: 'unit', id: HASH, token_hash: HASH, unit_code: 'A-1', state: 'stopped', open_count: 1, can_stop: false },
  ], total: 1, pages: 1, page: 0 });
  await render(<LinksScreen />, { wrapper });
  expect(await screen.findByTestId('link-row')).toBeTruthy();
  expect(m.sentLinkHistory).toHaveBeenLastCalledWith({ focus, page: 0 }, expect.anything());
  expect(screen.queryByTestId('link-stop')).toBeNull();
  mockRoute.params = undefined;
});

test('a comparison in Sent Links opens its permitted matching detail', async () => {
  const focus = `compare:${HASH}`;
  mockRoute.params = { focus };
  m.sentLinkHistory.mockResolvedValue({ rows: [{ kind: 'compare', id: HASH, token_hash: HASH, codes: ['A-1', 'B-2'] }], total: 1, pages: 1, page: 0 });
  m.recentComparisons.mockResolvedValue({ items: [{ token_hash: HASH }] });
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <QueryClientProvider client={new QueryClient()}><LinksScreen /></QueryClientProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  await fireEvent.press(await screen.findByTestId('link-comparison-details'));
  expect(mockNavigate).toHaveBeenCalledWith('Compare', { focus: HASH });
  mockRoute.params = undefined;
});

test('Most opened requests the corresponding server sort', async () => {
  m.sentLinkHistory.mockResolvedValue({ rows: [], total: 0, pages: 1, page: 0 });
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <QueryClientProvider client={new QueryClient()}><LinksScreen /></QueryClientProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  await fireEvent.press(await screen.findByTestId('links-filters'));
  await fireEvent.press(await screen.findByTestId('links-sort'));
  await fireEvent.press(await screen.findByTestId('links-sort-opt-most-opened'));
  await waitFor(() => expect(m.sentLinkHistory).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'most-opened' }), expect.anything()));
});
