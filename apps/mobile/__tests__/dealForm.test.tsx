import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../src/api';
import { DealForm } from '../src/components/DealForm';

jest.mock('../src/api', () => ({ api: { dealFinanceDefaults: jest.fn().mockResolvedValue({ presets: {} }), createDeal: jest.fn() } }));

test('a second successful entry uses a new idempotency key', async () => {
  const createDeal = jest.mocked(api.createDeal);
  createDeal.mockResolvedValueOnce({ ok: true, ref: 'D-0001', duplicate: false }).mockResolvedValueOnce({ ok: true, ref: 'D-0002', duplicate: false });
  await render(<QueryClientProvider client={new QueryClient()}><DealForm lead="L-0001" /></QueryClientProvider>);

  await fireEvent.changeText(screen.getByTestId('deal-commission'), '1000');
  await fireEvent.press(screen.getByTestId('deal-save'));
  await waitFor(() => expect(screen.getByTestId('deal-commission').props.value).toBe(''));

  await fireEvent.changeText(screen.getByTestId('deal-commission'), '2000');
  await fireEvent.press(screen.getByTestId('deal-save'));
  await waitFor(() => expect(screen.getByTestId('deal-msg').props.children).toContain('D-0002'));
  expect(createDeal.mock.calls[1][0].idem).not.toBe(createDeal.mock.calls[0][0].idem);
});
