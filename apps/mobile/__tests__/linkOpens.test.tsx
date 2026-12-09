import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { LinksScreen } from '../src/screens/DealsScreens';
import { api } from '../src/api';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useRoute: () => ({ params: undefined }) }));
jest.mock('../src/api', () => ({ api: { openedLinks: jest.fn(), linkOpens: jest.fn(), revokeLink: jest.fn() } }));
const m = api as unknown as Record<string, jest.Mock>;
const HASH = 'a'.repeat(64);

test('an opened link lists every open with its time and device', async () => {
  m.openedLinks.mockResolvedValue({ rows: [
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
  expect(m.linkOpens).toHaveBeenCalledWith(HASH);
  expect(screen.getAllByText(/(iPhone · device 1|آيفون · جهاز 1)/)).toHaveLength(2);
  expect(screen.getByText(/(Android · device 2|أندرويد · جهاز 2)/)).toBeTruthy();
});

test('a broker stops a link after one confirm; the list is reloaded', async () => {
  m.openedLinks.mockResolvedValue({ rows: [{ token_hash: HASH, unit_code: 'A-1', open_count: 0, devices: 0, created_at: '2026-11-27T09:00:00Z' }], total: 1, pages: 1, page: 0 });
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
  await waitFor(() => expect(m.openedLinks.mock.calls.length).toBeGreaterThan(1));
});
