import { ApiClientError } from '@wehdathub/shared';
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

test('deal warning keeps the form locked through confirmation and unlocks on cancellation', async () => {
  const create = jest.mocked(api.createDeal).mockReset();
  const warning = new ApiClientError(409, 'error', null, { warning: 'duplicate_live_unit', message: 'Already sold' });
  let finish!: () => void;
  create.mockRejectedValueOnce(warning).mockRejectedValueOnce(warning).mockImplementationOnce(() =>
    new Promise((resolve) => { finish = () => resolve({ ok: true, ref: 'D-0045', duplicate: false }); }));
  await render(<QueryClientProvider client={new QueryClient()}><DealForm lead="L-0042" unit="MV-1" /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('deal-commission'), '1000');
  await fireEvent.press(screen.getByTestId('deal-save'));
  await fireEvent.press(await screen.findByTestId('warning-sheet-cancel'));
  expect(create).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('deal-commission').props.editable).toBe(true);
  await fireEvent.press(screen.getByTestId('deal-save'));
  expect(await screen.findByText('L-0042 · MV-1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('confirm-warning'));
  expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ confirm_duplicate: '1' }));
  expect(screen.getByTestId('deal-commission').props.editable).toBe(false);
  expect(screen.getByTestId('deal-save-draft').props.accessibilityState.disabled).toBe(true);
  finish();
  await waitFor(() => expect(screen.getByTestId('deal-commission').props.editable).toBe(true));
});
