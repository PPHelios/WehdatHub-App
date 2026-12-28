import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../src/api';
import { DealMoneySheet } from '../src/components/DealMoneySheet';
import { setSoloAccount } from '../src/soloAccount';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/auth', () => ({ currentLang: () => 'en' }));
jest.mock('../src/api', () => ({ api: { dealMoney: jest.fn(), dealMoneyCommand: jest.fn() } }));

test('confirms an office handover with the exact original currency amount', async () => {
  const query = jest.mocked(api.dealMoney);
  const command = jest.mocked(api.dealMoneyCommand);
  query.mockResolvedValue({
    balances: [{ id: 'balance-1', currency: 'USD', payer: 'seller', agreed_minor: '12000',
      collected_minor: '0', with_brokers_minor: '7525', outstanding_minor: '12000', external_minor: '0', remind_on: null }],
    pending: [{ id: 'entry-1', balance_id: 'balance-1', collector_name: 'Sam', remaining_minor: '7525' }],
  });
  command.mockResolvedValue({ ok: true });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const cashKey = ['cashActivity', 'received'];
  const summaryKey = ['deal-money-summary'];
  client.setQueryData(cashKey, {});
  client.setQueryData(summaryKey, {});
  await render(<QueryClientProvider client={client}><DealMoneySheet dealRef="D-0001" onClose={jest.fn()} /></QueryClientProvider>);
  await fireEvent.press(await screen.findByText('Confirm handover · Sam · 75.25 USD'));
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(command).toHaveBeenCalledWith('D-0001', {
    action: 'confirm', entryId: 'entry-1', amount: '75.25', idem: expect.any(String),
  }));
  await waitFor(() => expect(client.getQueryState(cashKey)?.isInvalidated).toBe(true));
  expect(client.getQueryState(summaryKey)?.isInvalidated).toBe(true);
});

test('solo mode shows Collections and hides internal broker payouts and handovers', async () => {
  setSoloAccount(true);
  try {
    jest.mocked(api.dealMoney).mockResolvedValue({
      canConfigure: true,
      balances: [{ id: 'balance-1', currency: 'EGP', payer: 'client', agreed_minor: '100000',
        collected_minor: '50000', with_brokers_minor: '0', outstanding_minor: '50000', external_minor: '0', remind_on: null }],
      pending: [{ id: 'entry-1', balance_id: 'balance-1', collector_name: 'Sam', remaining_minor: '50000' }],
      allocations: [{ balance_id: 'balance-1', broker_id: 'b-1', name: 'Sam', rate_pct: '100', earn_minor: '100000', eligible_minor: '50000', paid_minor: '0' }],
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(<QueryClientProvider client={client}><DealMoneySheet dealRef="D-0002" onClose={jest.fn()} /></QueryClientProvider>);
    expect(await screen.findByText('Collections')).toBeTruthy();
    expect(await screen.findByText('Collected')).toBeTruthy();
    expect(screen.queryByText(/Reached the office/)).toBeNull();
    expect(screen.queryByText(/Mark paid/)).toBeNull();
    expect(screen.queryByText(/Confirm handover/)).toBeNull();
  } finally {
    setSoloAccount(false);
  }
});
