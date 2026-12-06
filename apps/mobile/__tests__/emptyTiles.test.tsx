import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { PerformanceGrid } from '../src/components/PerformanceGrid';
import { KpiTile } from '../src/components/SectionCard';

test('a tile with nothing in it is not shown, unless it answers a question', async () => {
  await render(<>
    <KpiTile testID="zero" label="Deals" value="0" />
    <KpiTile testID="zero-money" label="Commission" value="0 EGP" />
    <KpiTile testID="used" label="Leads" value="3" />
    <KpiTile testID="rate" label="Win rate" value="0%" />
    <KpiTile testID="answer" label="Overdue" value="0" keepZero />
  </>);
  expect(screen.queryByTestId('zero')).toBeNull();
  expect(screen.queryByTestId('zero-money')).toBeNull();
  expect(screen.getByTestId('used')).toBeTruthy();
  expect(screen.getByTestId('rate')).toBeTruthy();
  expect(screen.getByTestId('answer')).toBeTruthy();
});

test('a sales card with nothing in it is not shown', async () => {
  const card = (key: string, total: number) => ({ key, title: key, total, values: [total], explanation: '', open: () => {} });
  await render(<PerformanceGrid lang="en" cards={[card('Primary', 0), card('Resale', 2)]} />);
  expect(screen.queryByText('Primary')).toBeNull();
  expect(screen.getByText('Resale')).toBeTruthy();
});
