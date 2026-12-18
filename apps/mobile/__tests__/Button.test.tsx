import React from 'react';
import { fireEvent, render, screen, act } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Button } from '../src/components/Button';

test('a held primary button loses its shadow and gets it back on release', async () => {
  await render(<Button label="Go" onPress={jest.fn()} />);
  const shadow = () => StyleSheet.flatten(screen.getByRole('button').props.style).elevation;
  expect(shadow()).toBe(1);
  await fireEvent(screen.getByRole('button'), 'pressIn');
  expect(shadow()).toBeUndefined();
  await fireEvent(screen.getByRole('button'), 'pressOut');
  expect(shadow()).toBe(1);
});

test('a button with an icon draws it before the label and hides it while busy', async () => {
  const { rerender } = await render(<Button label="Delete" icon="trash" onPress={jest.fn()} />);
  expect(screen.getByText('Delete')).toBeTruthy();
  expect(JSON.stringify(screen.toJSON())).toContain('M3 6h18');
  await rerender(<Button label="Delete" icon="trash" onPress={jest.fn()} loading />);
  expect(JSON.stringify(screen.toJSON())).not.toContain('M3 6h18');
});

test('shows a spinner while loading and ignores taps', async () => {
  const onPress = jest.fn();
  await render(<Button label="Go" onPress={onPress} loading />);
  expect(screen.getByTestId('button-spinner')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).not.toHaveBeenCalled();
});

test('a second tap while the action runs is ignored', async () => {
  let release!: () => void;
  const onPress = jest.fn().mockImplementationOnce(() => new Promise<void>((r) => { release = r; }));
  await render(<Button label="Go" onPress={onPress} />);
  const button = screen.getByRole('button');
  const first = fireEvent.press(button); // settles when the action ends
  await fireEvent.press(button); // ignored
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('button-spinner')).toBeTruthy(); // the spinner shows by itself while the action runs
  await act(async () => release());
  await first;
  expect(screen.queryByTestId('button-spinner')).toBeNull();
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(2);
});
