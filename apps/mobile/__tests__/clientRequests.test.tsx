import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClientRequestsScreen } from '../src/screens/ClientRequestsScreen';
import { api } from '../src/api';
import { currentLang } from '../src/auth';
import { t } from '../src/i18n';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockNavigate = jest.fn();
jest.mock('../src/api', () => ({ api: { clientRequests: jest.fn(), clientRequestDelete: jest.fn(), clientRequestFulfil: jest.fn(), search: jest.fn(), addClientRequest: jest.fn() } }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
const m = api as unknown as Record<string, jest.Mock>;
const row = { id: 'r1', summary: '3 beds in Obour, up to 5M', lead: { ref: 'L-0007', name: 'Sara' }, matches: 4, alerts: true, fulfilled_at: null, created_at: '2026-11-14T10:00:00Z' };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 700 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ClientRequestsScreen /></SafeAreaProvider></QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  m.clientRequests.mockResolvedValue({ items: [row], page: 1, more: false });
});

test('pending requests show the lead and open it', async () => {
  await wrap();
  await waitFor(() => expect(screen.getByText(/3 beds in Obour/)).toBeTruthy());
  await fireEvent.press(screen.getByTestId('request-lead-r1'));
  expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-0007' });
});

test('a request can be marked fulfilled, and the Fulfilled tab asks for that tab', async () => {
  m.clientRequestFulfil.mockResolvedValue({ ok: true });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('request-fulfil-r1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('request-fulfil-r1'));
  await waitFor(() => expect(m.clientRequestFulfil).toHaveBeenCalledWith('r1'));
  await fireEvent.press(screen.getByText('اتنفذت'));
  await waitFor(() => expect(m.clientRequests).toHaveBeenCalledWith('fulfilled', 1));
});

test('deleting a request asks first, then deletes', async () => {
  m.clientRequestDelete.mockResolvedValue({ ok: true });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('request-delete-r1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('request-delete-r1'));
  expect(m.clientRequestDelete).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByTestId('request-delete-confirm'));
  await waitFor(() => expect(m.clientRequestDelete).toHaveBeenCalledWith('r1'));
});

test('adding a request sends the description with the lead', async () => {
  m.addClientRequest.mockResolvedValue({ id: 'r2' });
  await wrap();
  await fireEvent.press(screen.getByTestId('request-add'));
  await fireEvent.changeText(screen.getByTestId('request-q'), '3 beds Obour');
  await fireEvent.changeText(screen.getByTestId('request-lead'), 'L-0007');
  await fireEvent.press(screen.getByTestId('request-save'));
  await waitFor(() => expect(m.addClientRequest).toHaveBeenCalledWith('3 beds Obour', 'L-0007', true));
});

test('switching to Fulfilled hides pending rows while the new filter loads', async () => {
  m.clientRequests.mockResolvedValueOnce({ items: [row], page: 1, more: false })
    .mockReturnValueOnce(new Promise(() => {}));
  await wrap();
  await screen.findByTestId('request-r1');
  await fireEvent.press(screen.getByText(t(currentLang(), 'tabFulfilled')));
  expect(screen.queryByTestId('request-r1')).toBeNull();
  expect(m.clientRequests).toHaveBeenLastCalledWith('fulfilled', 1);
});

test('a failed next page can be retried without losing the first page', async () => {
  m.clientRequests.mockResolvedValueOnce({ items: [row], page: 1, more: true })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [{ ...row, id: 'r2' }], page: 2, more: false });
  await wrap();
  await screen.findByTestId('request-r1');
  await fireEvent(screen.getByTestId('client-requests-list'), 'onEndReached');
  const retry = await screen.findByRole('button', { name: t(currentLang(), 'retry') });
  expect(screen.getByTestId('request-r1')).toBeTruthy();
  await fireEvent.press(retry);
  await screen.findByTestId('request-r2');
  expect(m.clientRequests.mock.calls).toEqual([['pending', 1], ['pending', 2], ['pending', 2]]);
});
