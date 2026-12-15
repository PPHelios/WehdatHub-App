import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../src/api';
import { ReportInline } from '../src/assistant/ReportInline';

jest.mock('../src/api', () => ({ api: { dealReport: jest.fn() } }));

test('the chat deals card names the month and the days of each week, without weeks still to come', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-13T10:00:00Z') });
  jest.mocked(api.dealReport).mockResolvedValue({ summary: { from: '2026-12-01', to: '2027-01-01', weeks: [2, 4, 0, 0, 0] } } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(<QueryClientProvider client={client}><ReportInline report={{ kind: 'deals' }} lang="en" onOpenFull={() => {}} /></QueryClientProvider>);
  expect(await screen.findByText('Closed deals · December 2026')).toBeTruthy();
  expect(screen.getByText('‎1–7‎ December')).toBeTruthy();
  expect(screen.getByText('‎8–14‎ December')).toBeTruthy();
  expect(screen.queryByText(/15–21/)).toBeNull();
  jest.useRealTimers();
});
