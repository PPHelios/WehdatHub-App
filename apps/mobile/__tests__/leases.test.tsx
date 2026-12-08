import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LeasesScreen } from '../src/screens/LeasesScreen';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: undefined }), useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/api', () => ({ api: { leases: jest.fn() } }));
const m = api as unknown as { leases: jest.Mock };

test('the leases list opens the unit lease card', async () => {
  m.leases.mockResolvedValue({ items: [{ code: 'R-1', tenant_name: 'Omar', tenant_ref: 'L-0042', broker_name: 'Sara', rent: 20000, end: '2027-01-10', daysLeft: 58, done: false, doneKind: null }] });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeasesScreen /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('lease-R-1')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('lease-R-1'));
  expect(mockNavigate).toHaveBeenCalledWith('Unit', { code: 'R-1' });
});

test('a failed lease page keeps the current rows and can be retried', async () => {
  const first = { code: 'R-1', end: '2027-01-10', daysLeft: 58, done: false };
  m.leases.mockClear().mockResolvedValueOnce({ items: [first], nextOffset: 50 })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [{ ...first, code: 'R-2' }], nextOffset: null });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeasesScreen /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('lease-R-1')).toBeTruthy());
  await fireEvent(screen.getByTestId('leases-list'), 'endReached');
  const retry = await screen.findByRole('button', { name: /Retry|حاول تاني/ });
  expect(screen.getByTestId('lease-R-1')).toBeTruthy();
  await fireEvent.press(retry);
  expect(await screen.findByTestId('lease-R-2')).toBeTruthy();
  expect(m.leases.mock.calls.map((args) => args[2])).toEqual([0, 50, 50]);
});
