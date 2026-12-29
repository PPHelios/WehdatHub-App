import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { EmptyView } from '../src/components/StateViews';

test('EmptyView has an icon and a primary action that runs', async () => {
  const onAction = jest.fn();
  await render(<EmptyView title="Nothing" icon="units" actionLabel="Add unit" onAction={onAction} />);
  expect(screen.getByTestId('empty-icon')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('empty-action'));
  expect(onAction).toHaveBeenCalledTimes(1);
});

test('EmptyView can omit the action when there is no next step', async () => {
  await render(<EmptyView title="Nothing" icon="units" />);
  expect(screen.getByTestId('empty-icon')).toBeTruthy();
  expect(screen.queryByTestId('empty-action')).toBeNull();
});

test('the type refuses an EmptyView without an icon', () => {
  const never = (_: React.ReactElement) => undefined;
  // @ts-expect-error icon is required
  never(<EmptyView title="x" actionLabel="Go" onAction={() => undefined} />);
});
