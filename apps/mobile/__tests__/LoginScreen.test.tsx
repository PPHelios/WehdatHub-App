import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LoginScreen } from '../src/screens/LoginScreen';
import { api } from '../src/api';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({
  api: {
    trialOptions: jest.fn(),
    signup: jest.fn(),
    requestCode: jest.fn(),
    verifyCode: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'ar-EG' } as never);
  mockedApi.trialOptions.mockResolvedValue({
    enabled: true,
    waAvailable: true,
    tiers: {
      solo: { enabled: true, days: 14, credits: 80, seats: 1, units: 50 },
      team: { enabled: true, days: 14, credits: 200, seats: 5, units: 50 },
    },
  });
});

test('switches to Start Free Trial, shows dynamic tiers & Telegram pitch, and warns before WhatsApp fallback', async () => {
  mockedApi.signup.mockResolvedValue({
    ok: true,
    channel: 'whatsapp',
    verifyUrl: 'https://wa.me/201099990000?text=VERIFY%20su_abc',
    phone: '+201012345678',
    codeMinutes: 10,
  });
  const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);

  await render(<LoginScreen />);
  const startBtn = await screen.findByTestId('mode-signup');
  fireEvent.press(startBtn);

  expect(await screen.findByTestId('tg-pitch-card')).toBeTruthy();
  expect(screen.getByTestId('tier-solo')).toBeTruthy();
  expect(screen.getByTestId('tier-team')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('signup-name'), 'Kareem');
  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(screen.getByTestId('signup-whatsapp'));

  await fireEvent.press(await screen.findByTestId('wa-warn-sheet-action-0'));

  await waitFor(() => expect(mockedApi.signup).toHaveBeenCalledWith({
    name: 'Kareem',
    phone: '01012345678',
    agency: undefined,
    tier: 'solo',
    channel: 'whatsapp',
    lang: 'ar',
  }));
  await waitFor(() => expect(openSpy).toHaveBeenCalledWith('https://wa.me/201099990000?text=VERIFY%20su_abc'));
  expect(screen.getByTestId('code-input')).toBeTruthy();
});

test('signup copy follows the phone language, and an English phone sees the tier line in English', async () => {
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'en-US' } as never);
  await render(<LoginScreen />);
  fireEvent.press(await screen.findByTestId('mode-signup'));
  expect(await screen.findByText('14 days · 50 units · 80 credits')).toBeTruthy();
  expect(screen.getByText('Your details')).toBeTruthy();
});

test('without Telegram installed it shows the install hint and does not call signup', async () => {
  jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
  await render(<LoginScreen />);
  fireEvent.press(await screen.findByTestId('mode-signup'));
  await fireEvent.changeText(await screen.findByTestId('signup-name'), 'Kareem');
  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  expect(await screen.findByTestId('tg-install-hint')).toBeTruthy();
  expect(mockedApi.signup).not.toHaveBeenCalled();
});

test('the language pill updates the sign-in description and a code message already on screen', async () => {
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByTestId('login-lang-en'));
  expect(screen.getByText('A code reaches you through the bot (Telegram or WhatsApp).')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(screen.getByTestId('send-code'));
  expect(await screen.findByText('If this number is registered, the code reaches you through the bot within a minute.')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('login-lang-ar'));
  expect(screen.getByText('لو الرقم ده مسجل، الكود هيوصلك على البوت خلال دقيقة.')).toBeTruthy();
  expect(screen.getByTestId('login-lang-ar').props.accessibilityState.selected).toBe(true);
  expect(screen.getByTestId('code-input')).toBeTruthy();
});
