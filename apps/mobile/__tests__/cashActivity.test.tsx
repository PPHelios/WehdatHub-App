import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../src/api';
import { CashActivityScreen } from '../src/screens/CashActivityScreen';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useRoute: () => ({ params: { metric: 'received', from: '2026-12-01', to: '2026-12-08' } }) }));
jest.mock('../src/api', () => ({ api: { cashActivity: jest.fn() } }));

test('a failed cash activity page preserves earlier entries and retries the same offset', async () => {
  const cashActivity = api.cashActivity as jest.Mock;
  const row = { id: 'a', amount: '10.00', currency: 'EGP', day: '2026-12-03', ref: 'D-1' };
  cashActivity.mockResolvedValueOnce({ items: [row], more: true })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [{ ...row, id: 'b', amount: '20.00' }], more: false });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CashActivityScreen /></QueryClientProvider>);
  expect(await screen.findByText(/^10 (EGP|جنيه)$/)).toBeTruthy();
  await fireEvent(screen.getByTestId('cash-activity-list'), 'endReached');
  const retry = await screen.findByRole('button', { name: /Retry|حاول تاني/ });
  expect(screen.getByText(/^10 (EGP|جنيه)$/)).toBeTruthy();
  await fireEvent.press(retry);
  expect(await screen.findByText(/^20 (EGP|جنيه)$/)).toBeTruthy();
  expect(cashActivity.mock.calls.map((args) => args[3])).toEqual([0, 30, 30]);
});
