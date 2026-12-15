import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { HomeMoneyFigure } from '@wehdathub/shared';
import { FinanceHighlights } from '../src/components/FinanceHighlights';
import { LeadStageBreakdown, roundedShares } from '../src/components/LeadStageBreakdown';
import { MonthlyTargetCard } from '../src/components/MonthlyTargetCard';
import { useToastStore } from '../src/components/Toast';
import { themeFor } from '../src/theme';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));

const figure = (over: Partial<HomeMoneyFigure> = {}): HomeMoneyFigure => ({
  from: '2026-11-01T00:00:00Z', to: '2026-11-30T23:59:59Z', display: 'EGP 120,000', missing: [], original: ['EGP 120,000'],
  currencies: [
    { currency: 'EGP', amount: '100000', rate: null, rateSavedAt: null, egp: '100000' },
    { currency: 'USD', amount: '1000', rate: null, rateSavedAt: null, egp: null },
  ],
  ...over,
});

beforeEach(() => { mockNavigate.mockReset(); useToastStore.setState({ text: '', bad: false, n: 0 } as never); });

test('money cards show the card titles and the EGP total', async () => {
  await render(<FinanceHighlights lang="en" cash={{ received: figure(), paid: figure({ display: 'EGP 5,000' }) }} />);
  expect(screen.getByText('Money received')).toBeTruthy();
  expect(screen.getByText('Money paid')).toBeTruthy();
  expect(screen.getAllByText(/EGP 120,000/).length).toBeGreaterThan(0);
});

test('an info tap on a money card explains the EGP estimate and the missing rate', async () => {
  await render(<FinanceHighlights lang="en" cash={{ received: figure(), paid: figure() }} />);
  fireEvent.press(screen.getByLabelText('About Money received'));
  const text = useToastStore.getState().text;
  expect(text).toContain('Dated by the transaction');
  expect(text).toContain('Rate not set');
});

test('booked commission and developer rows render in Arabic', async () => {
  await render(
    <FinanceHighlights
      lang="ar"
      booked={figure({ display: 'EGP 50,000' })}
      developer={{ from: '2026-11-01T00:00:00Z', to: '2026-11-30T23:59:59Z', expected: 30000, count: 2, claimable: 1, overdue: 0 }}
    />
  );
  expect(screen.getByText('عمولة الريسيل والإيجارات')).toBeTruthy();
  expect(screen.getByText('عمولة المطور المتوقعة')).toBeTruthy();
  expect(screen.getByText('عمولات جاهزة للمطالبة')).toBeTruthy();
});

test('stage breakdown shows total, preserves 0-count open pipeline rows, and hides 0-count cohort rows', async () => {
  const stages = {
    from: '2026-11-01T00:00:00Z', to: '2026-11-30T23:59:59Z',
    pipeline: [{ stage: 'new' as const, count: 4 }, { stage: 'reservation' as const, count: 0 }, { stage: 'won' as const, count: 1 }],
    cohort: [{ stage: 'contacted' as const, count: 2 }, { stage: 'reservation' as const, count: 0 }],
  };
  await render(<LeadStageBreakdown lang="en" stages={stages} open={jest.fn()} />);
  expect(screen.getByText('Leads by stage')).toBeTruthy();
  expect(screen.getByTestId('stage-total').props.children).toBe('5');
  expect(screen.getByText('Open pipeline')).toBeTruthy();
  expect(screen.getByTestId('bar-reservation')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('About leads by stage'));
  expect(useToastStore.getState().text).toContain('All currently open agency leads');
  await fireEvent.press(screen.getByText('New leads'));
  expect(screen.getByTestId('stage-total').props.children).toBe('2');
  expect(screen.queryByTestId('bar-reservation')).toBeNull();
});

test('roundedShares keeps positive stage percentages summing to 100 and chart series covers all 10 stages', () => {
  const shares = roundedShares([10, 15, 16, 11, 14, 0, 14]);
  expect(shares).toEqual([12, 19, 20, 14, 18, 0, 17]);
  expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
  expect(new Set(themeFor('light').chart.series).size).toBe(10);
  expect(new Set(themeFor('dark').chart.series).size).toBe(10);
});

test('monthly target card shows its goals and explains the period rule on tap', async () => {
  await render(
    <MonthlyTargetCard
      lang="en"
      target={{ from: '2026-11-01T00:00:00Z', to: '2026-11-30T23:59:59Z', deals: 3, target_deals: 10, commission: 40000, target_commission: 100000 } as never}
      open={jest.fn()}
    />
  );
  expect(screen.getByText(/Commission in EGP/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('About monthly targets'));
  expect(useToastStore.getState().text).toContain('The period filter does not change this card.');
});
