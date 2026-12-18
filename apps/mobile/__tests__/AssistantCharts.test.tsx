import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { AssistantCard } from '@wehdathub/shared';
import { AssistantCards } from '../src/components/AssistantCards';
import { MetricRow } from '../src/components/charts/MetricRow';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { api } from '../src/api';

const noop = async () => undefined;
const cards: AssistantCard[] = [
  { kind: 'metric_row', title: 'Agency - November', comparisonLabel: 'Compared with October', items: [{ label: 'Leads', value: 12, delta: 25, deltaGood: true }, { label: 'Response (min)', value: 9, delta: -4, deltaGood: true }, { label: 'Deals', value: 2, delta: -10, deltaGood: false }] },
  { kind: 'bar_breakdown', title: 'Deals by broker', summary: 'Deals by broker: Sara 3', rows: [{ key: 'b1', label: 'Sara', count: 3, avatarUrl: 'https://x/a.png' }, { key: 'b2', label: 'Nour', count: 1 }] },
  { kind: 'trend', title: 'Leads per week', points: [{ label: '01/01', value: 2 }, { label: '01/08', value: 9 }], direction: 'rising', directionLabel: 'Rising', changePct: 80, summary: 'Leads per week: Rising', link: { screen: 'Dashboard', params: {} } },
  { kind: 'share', title: 'Won vs lost', total: 4, parts: [{ key: 'w', label: 'Won', value: 3, pct: 75 }, { key: 'l', label: 'Lost', value: 1, pct: 25 }], summary: 'Won vs lost: Won 75%' },
  { kind: 'price_range', title: 'Prices in X', place: 'X', unit: 'EGP', units: 5, min: 1e6, max: 5e6, median: 2e6, bins: [{ from: 1e6, to: 3e6, count: 3 }, { from: 3e6, to: 5e6, count: 2 }], budget: { value: 4e6, label: 'Client budget 4M' }, summary: 'Prices in X: 1M-5M' },
  { kind: 'compare', title: 'Unit comparison', columns: [{ code: 'A1', title: null }, { code: 'B2', title: null }], rows: [{ key: 'price', label: 'Price', values: ['5,000,000', '4,000,000'], best: 1 }, { key: 'finishing', label: 'Finishing', values: ['full', null], best: null }], summary: 'Unit comparison: A1 / B2' },
  // a kind this app version does not know: falls back to its summary as text
  { kind: 'heatmap', summary: 'Heat summary' } as unknown as AssistantCard,
];

test('renders every chart kind, delta arrows, budget pill, best value, and unknown-kind fallback', async () => {
  const onNavigateLink = jest.fn();
  await render(
    <AssistantCards
      response={{ intent: 'crm_brief', headline: 'h', aiUsed: false, cards }}
      query="q" ar={false}
      onAssignLead={noop} onNudgeLead={noop} onOpenLead={jest.fn()} onOpenUnit={jest.fn()} onPivotPrimary={jest.fn()}
      onNavigateLink={onNavigateLink} onOpenQueue={jest.fn()}
    />,
  );
  for (const id of ['card-metric-row', 'card-bar-breakdown', 'card-trend', 'card-share', 'card-price-range', 'card-compare', 'card-text-answer']) {
    expect(screen.getByTestId(id)).toBeTruthy();
  }
  expect(screen.getByText('Agency - November')).toBeTruthy();
  expect(screen.getByText('Compared with October')).toBeTruthy();
  expect(screen.getByText('▲ 25')).toBeTruthy();
  expect(screen.getByText('▼ 4')).toBeTruthy();
  expect(screen.getByText('▼ 10')).toBeTruthy();
  expect(screen.getByText('Client budget 4M')).toBeTruthy();
  expect(screen.getByTestId('compare-best-price')).toBeTruthy();
  expect(screen.getByText('Heat summary')).toBeTruthy();
  expect(screen.getByLabelText('Won vs lost: Won 75%')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Leads per week: Rising'));
  expect(onNavigateLink).toHaveBeenCalledWith('Dashboard', {});
});

test('opens and pages the records for the selected metric', async () => {
  const filter = { kind: 'followed_up' as const, ids: null };
  const detail = jest.spyOn(api, 'assistantEvidence')
    .mockResolvedValueOnce({ items: [{ id: 'event-a', ref: 'L-0001', name: 'Sara', at: '2026-11-28T09:00:00Z', minutes: 1500 }], nextOffset: 20 })
    .mockResolvedValueOnce({ items: [{ id: 'event-b', ref: 'L-0001', name: 'Sara', at: '2026-11-28T10:00:00Z' }], nextOffset: null });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onOpenLead = jest.fn();
  try {
    await render(<QueryClientProvider client={client}>
      <MetricRow card={{ kind: 'metric_row', items: [{ label: 'Completed follow-ups', value: 2, evidence: filter }] }}
        lang="en" num={String} onOpenLead={onOpenLead} />
    </QueryClientProvider>);
    expect(detail).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Completed follow-ups'));
    await fireEvent.press(await screen.findByText('L-0001 · Sara'));
    expect(screen.getByText(/1 day 1 hour/)).toBeTruthy();
    expect(onOpenLead).toHaveBeenCalledWith('L-0001');
    await fireEvent.press(screen.getByTestId('assistant-evidence-more'));
    await screen.findByText(/12:00/);
    expect(detail.mock.calls).toEqual([[filter, 0], [filter, 20]]);
    expect(screen.getAllByText('L-0001 · Sara')).toHaveLength(2);
  } finally {
    client.clear();
    detail.mockRestore();
  }
});

test('opens the exact deal from a proof row', async () => {
  const evidence = jest.spyOn(api, 'assistantEvidence').mockResolvedValue({
    items: [{ id: 'deal-a', ref: 'D-0025', name: 'A1', at: '2026-11-28T09:00:00Z' }], nextOffset: null,
  });
  const deal = jest.spyOn(api, 'dealDetail').mockResolvedValue({
    deal: { client_name: 'Sara', unit_code: 'A1', price: 5000000, commission_total: 50000, status: 'signed', closed_at: '2026-11-28T09:00:00Z' },
  });
  const client = new QueryClient();
  const onOpenLead = jest.fn();
  try {
    await render(<QueryClientProvider client={client}>
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <MetricRow card={{ kind: 'metric_row', items: [{ label: 'Deals', value: 1, evidence: { kind: 'deals', ids: null } }] }}
          lang="en" num={String} onOpenLead={onOpenLead} />
      </SafeAreaInsetsContext.Provider>
    </QueryClientProvider>);
    await fireEvent.press(screen.getByText('Deals'));
    await fireEvent.press(await screen.findByText('D-0025 · A1'));
    expect(await screen.findByText('Sara · A1')).toBeTruthy();
    expect(deal).toHaveBeenCalledWith('D-0025');
    expect(onOpenLead).not.toHaveBeenCalled();
  } finally {
    client.clear();
    evidence.mockRestore();
    deal.mockRestore();
  }
});

test('a stage chart with every count at zero draws nothing', async () => {
  await render(
    <AssistantCards
      response={{ intent: 'crm_leads', headline: 'h', aiUsed: false, cards: [{ kind: 'bar_breakdown', title: 't', layout: 'stages', rows: [{ key: 'new', label: 'New', count: 0 }] }] }}
      query="q" ar={false}
      onAssignLead={noop} onNudgeLead={noop} onOpenLead={jest.fn()} onOpenUnit={jest.fn()} onPivotPrimary={jest.fn()}
      onNavigateLink={jest.fn()} onOpenQueue={jest.fn()}
    />,
  );
  expect(screen.queryByTestId('card-bar-breakdown')).toBeNull();
});
