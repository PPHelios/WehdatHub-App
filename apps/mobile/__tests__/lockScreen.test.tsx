import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LockScreen } from '../src/components/LockScreen';
import { useLock } from '../src/lock';

test('a failed or cancelled unlock shows an error instead of nothing', async () => {
  useLock.setState({ unlock: jest.fn().mockResolvedValue(false) });
  await render(<LockScreen />);
  expect(screen.queryByRole('alert')).toBeNull();
  await fireEvent.press(screen.getByTestId('unlock'));
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
});

test('an unlock that throws also shows the error', async () => {
  useLock.setState({ unlock: jest.fn().mockRejectedValue(new Error('cancelled')) });
  await render(<LockScreen />);
  await fireEvent.press(screen.getByTestId('unlock'));
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
});
