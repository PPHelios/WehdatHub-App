import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SegmentedControl } from '../src/components/Charts';
import { HubTabs, orderLeadTabs } from '../src/components/HubTabs';

const layout = (x: number) => ({ nativeEvent: { layout: { x, y: 0, width: 80, height: 46 } } });
const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];

it('a switch draws one sliding pill once the open option is measured', async () => {
  await render(<SegmentedControl testID="s" value="b" onChange={() => {}} options={options} />);
  expect(screen.queryByTestId('s-glide')).toBeNull();
  await fireEvent(screen.getByTestId('s-b'), 'layout', layout(80));
  expect(screen.getByTestId('s-glide')).toBeTruthy();
});

it('section tabs draw one sliding underline once the open tab is measured', async () => {
  await render(<HubTabs active="a" onSelect={() => {}} tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} />);
  await fireEvent(screen.getByTestId('hub-tab-a'), 'layout', layout(0));
  expect(screen.getByTestId('hub-tab-underline')).toBeTruthy();
});

test('calls stay third with or without Pipeline and hidden calls stay hidden', () => {
  const order = (...ids: string[]) => orderLeadTabs(ids.map(id => ({ id }))).map(tab => tab.id);
  expect(order('calendar', 'pipeline', 'requests', 'coldcalls')).toEqual(['calendar', 'pipeline', 'coldcalls', 'requests']);
  expect(order('calendar', 'coldCalls', 'requests', 'compare')).toEqual(['calendar', 'requests', 'coldCalls', 'compare']);
  expect(order('calendar', 'requests')).toEqual(['calendar', 'requests']);
});
