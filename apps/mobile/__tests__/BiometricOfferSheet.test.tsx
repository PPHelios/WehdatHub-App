import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../src/auth';
import * as bio from '../src/biometricAuth';
import { BiometricOfferSheet } from '../src/components/BiometricOfferSheet';
import { t } from '../src/i18n';
import { useLock } from '../src/lock';

jest.mock('../src/biometricAuth', () => {
  const actual = jest.requireActual('../src/biometricAuth');
  return {
    ...actual,
    getBiometricHint: jest.fn().mockResolvedValue(null),
    enableBiometricSignIn: jest.fn().mockResolvedValue(true),
    disableBiometricSignIn: jest.fn().mockResolvedValue(undefined),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn', own: null, broker: { id: 1, name: 'Test', lang: 'en', role: 'broker' } as any });
  bio.useBiometricOffer.setState({ visible: true });
  useLock.setState({ enabled: false, locked: false, keyMissing: false });
});

test('shows both toggles with descriptions and Not now initially', async () => {
  await render(<BiometricOfferSheet />);
  expect(screen.getByText(t('en', 'bioSetting'))).toBeTruthy();
  expect(screen.getByText(t('en', 'bioSettingHint'))).toBeTruthy();
  expect(screen.getByText(t('en', 'lockSetting'))).toBeTruthy();
  expect(screen.getByText(t('en', 'lockSettingHint'))).toBeTruthy();
  expect(screen.getByText(t('en', 'bioOfferNo'))).toBeTruthy();
});

test('enabling biometric sign-in flips the switch and changes button to Done', async () => {
  await render(<BiometricOfferSheet />);
  await fireEvent(screen.getByTestId('biometric-offer-bio-switch'), 'valueChange', true);
  await waitFor(() => expect(bio.enableBiometricSignIn).toHaveBeenCalledWith(t('en', 'bioPromptTitle')));
  await waitFor(() => expect(screen.getByTestId('biometric-offer-bio-switch').props.value).toBe(true));
  expect(screen.getByText(t('en', 'bioOfferDone'))).toBeTruthy();
});

test('toggling app lock calls enable and disable', async () => {
  const enable = jest.fn().mockImplementation(async () => {
    useLock.setState({ enabled: true });
    return true;
  });
  const disable = jest.fn().mockImplementation(async () => {
    useLock.setState({ enabled: false });
  });
  useLock.setState({ enabled: false, enable, disable });

  await render(<BiometricOfferSheet />);
  await fireEvent(screen.getByTestId('biometric-offer-lock-switch'), 'valueChange', true);
  await waitFor(() => expect(enable).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByText(t('en', 'bioOfferDone'))).toBeTruthy());

  await fireEvent(screen.getByTestId('biometric-offer-lock-switch'), 'valueChange', false);
  await waitFor(() => expect(disable).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByText(t('en', 'bioOfferNo'))).toBeTruthy());
});
