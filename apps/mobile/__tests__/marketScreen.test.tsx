import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MarketScreen } from '../src/screens/MarketScreen';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { market: jest.fn() } }));
const m = api as unknown as { market: jest.Mock };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MarketScreen /></QueryClientProvider>);
const place = { area_id: 'a1', name_ar: 'التجمع', name_en: 'New Cairo', property_type: 'apartment', listing_type: 'sale' };

test('shows the agency funnel beside the market median and the reports for its places', async () => {
  m.market.mockResolvedValue({
    placesN: 1,
    agencyFunnel: [{ month: '2026-11', leads: 12, response_min: 8, rates: { contacted_pct: 66.7, viewing_pct: 25, deals_pct: 8.3, lost_pct: 16.7 } }],
    marketFunnel: [],
    reports: {
      demand: [{ ...place, suppressed: false, searches: 40, zero_result: 10, zero_pct: 25, supply: 30, hot: true }, { ...place, property_type: 'villa', suppressed: true, searches: null, zero_result: null, zero_pct: null, supply: null }],
      prices: [{ ...place, trend: [{ month: '2026-10', p25: 50000, p50: 60000, p75: 70000 }, { month: '2026-11', p25: 52000, p50: 62000, p75: 72000 }], last: { p25: 52000, p50: 62000, p75: 72000 } }],
      closing: [{ ...place, sold: 5, days: 41, gap_pct: -3.5 }],
      seasonality: [{ month: '2026-11', new_units: 20, searches: 90 }],
    },
  });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('mk-funnel-2026-11')).toBeTruthy());
  expect(screen.getByText(/Market median: Not enough data|متوسط السوق: بيانات قليلة/)).toBeTruthy();
  expect(screen.getByTestId('mk-demand')).toBeTruthy();
  expect(screen.getByText(/62,000 \(52,000 – 72,000\)/)).toBeTruthy();
  expect(screen.getAllByText(/بيانات قليلة|Not enough data/).length).toBeGreaterThan(1);
});

test('without places the agency sees the explanation instead of empty reports', async () => {
  m.market.mockResolvedValue({ placesN: 0, agencyFunnel: [], marketFunnel: [], reports: { demand: [], prices: [], closing: [], seasonality: [] } });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('mk-funnel')).toBeTruthy());
  expect(screen.queryByTestId('mk-demand')).toBeNull();
});
