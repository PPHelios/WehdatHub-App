import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { usePrefs } from '../src/prefs';
import { themeFor } from '../src/theme';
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
  const onPress = jest.fn().mockImplementationOnce(async () => {
    // Nest the second tap inside the first action so both events settle in order.
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('button-spinner')).toBeTruthy();
  });
  await render(<Button label="Go" onPress={onPress} />);
  const button = screen.getByRole('button');
  await fireEvent.press(button);
  expect(screen.queryByTestId('button-spinner')).toBeNull();
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(2);
});

test.each(['light', 'dark'] as const)('outlined actions stay distinct from their fill and page in %s mode', async (appearance) => {
  const original = usePrefs.getState().appearance;
  usePrefs.setState({ appearance });
  const { colors } = themeFor(appearance);
  try {
    for (const variant of ['tonal', 'quiet', 'secondary', 'raised', 'warn', 'critical'] as const) {
      const view = await render(<Button testID="outline" home variant={variant} label="Action" onPress={jest.fn()} />);
      const style = StyleSheet.flatten(view.getByTestId('outline').props.style);
      expect(style.borderWidth).toBeGreaterThan(0);
      expect([style.backgroundColor, colors.bg, colors.card, 'transparent']).not.toContain(style.borderColor);
      if (variant === 'tonal') expect(style.borderColor).toBe(colors.primaryText);
      await view.unmount();
    }
  } finally {
    usePrefs.setState({ appearance: original });
  }
});
