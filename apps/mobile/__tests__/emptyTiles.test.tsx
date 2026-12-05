import React from 'react';
import { render, screen } from '@testing-library/react-native';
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
