import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LockScreen } from '../src/components/LockScreen';
import { useAuth } from '../src/auth';
import { useLock } from '../src/lock';

jest.mock('../src/push', () => ({ stopPush: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../src/api', () => ({ api: { logout: jest.fn().mockResolvedValue(undefined) } }));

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

test('there is a way out: sign out turns the lock off', async () => {
  const disable = jest.fn().mockResolvedValue(undefined);
  const signOut = jest.fn().mockResolvedValue(undefined);
  useLock.setState({ disable, keyMissing: true });
  useAuth.setState({ signOut });
  await render(<LockScreen />);
  await fireEvent.press(screen.getByTestId('lock-signout'));
  await waitFor(() => expect(signOut).toHaveBeenCalled());
  expect(disable).toHaveBeenCalled();
});
