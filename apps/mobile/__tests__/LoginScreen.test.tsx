import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LoginScreen } from '../src/screens/LoginScreen';
import { api } from '../src/api';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({
  api: {
    trialOptions: jest.fn(),
    signup: jest.fn(),
    signupStatus: jest.fn(),
    whatsappLoginStart: jest.fn(),
    whatsappLoginStatus: jest.fn(),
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

test('switches to Start Free Trial, shows trial summary & credits info, and opens WhatsApp zero-outbound wait', async () => {
  mockedApi.signup.mockResolvedValue({
    ok: true,
    channel: 'whatsapp',
    verifyUrl: 'https://wa.me/201099990000?text=VERIFY%20su_abc',
    pollToken: 'poll_12345678901234567890',
    phone: '+201012345678',
    codeMinutes: 10,
  });
  const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);

  await render(<LoginScreen />);
  const startBtn = await screen.findByTestId('mode-signup');
  fireEvent.press(startBtn);

  expect(await screen.findByTestId('trial-summary')).toBeTruthy();
  expect(screen.queryByTestId('tg-pitch-card')).toBeNull();
  expect(screen.getByTestId('tier-solo')).toBeTruthy();
  expect(screen.getByTestId('tier-team')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('credits-what'));
  expect(screen.getByTestId('credits-explain')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('signup-name'), 'Kareem');
  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(screen.getByTestId('signup-whatsapp'));

  await waitFor(() => expect(mockedApi.signup).toHaveBeenCalledWith({
    name: 'Kareem',
    phone: '01012345678',
    agency: undefined,
    tier: 'solo',
    channel: 'whatsapp',
    lang: 'ar',
  }));
  await waitFor(() => expect(openSpy).toHaveBeenCalledWith('https://wa.me/201099990000?text=VERIFY%20su_abc'));
  expect(screen.getByTestId('wa-waiting')).toBeTruthy();
  expect(screen.getByTestId('reopen-wa')).toBeTruthy();
});

test('signup copy follows the phone language, and an English phone sees the tier line with seats in English', async () => {
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'en-US' } as never);
  await render(<LoginScreen />);
  fireEvent.press(await screen.findByTestId('mode-signup'));
  expect((await screen.findAllByText('14 days · 1 users · 50 units · 80 credits')).length).toBeGreaterThan(0);
  expect(screen.getByText('Details')).toBeTruthy();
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
  expect(screen.getByText('You’ll get a code from the Telegram bot.')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(screen.getByTestId('send-code'));
  expect(await screen.findByText('If this number is registered, the code reaches you through the bot within a minute.')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('login-lang-ar'));
  expect(screen.getByText('لو الرقم ده مسجل، الكود هيوصلك على البوت خلال دقيقة.')).toBeTruthy();
  expect(screen.getByTestId('login-lang-ar').props.accessibilityState.selected).toBe(true);
  expect(screen.getByTestId('code-input')).toBeTruthy();
});

test('returning WhatsApp login stays visible even when free signup is disabled', async () => {
  mockedApi.trialOptions.mockResolvedValue({
    enabled: false,
    waAvailable: true,
    tiers: {
      solo: { enabled: false, days: 14, credits: 80, seats: 1, units: 50 },
      team: { enabled: false, days: 14, credits: 200, seats: 5, units: 50 },
    },
  });
  await render(<LoginScreen />);
  expect(await screen.findByTestId('signin-whatsapp')).toBeTruthy();
  expect(screen.queryByTestId('mode-signup')).toBeNull();
});

test('resumes the same WhatsApp login after polling pauses and handles an unregistered sender', async () => {
  jest.useFakeTimers();
  try {
    mockedApi.whatsappLoginStart.mockResolvedValue({ ok: true, loginUrl: 'https://wa.me/201099990000', pollToken: 'login-poll', expiresMinutes: 10 });
    mockedApi.whatsappLoginStatus
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ status: 'not_found' });
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);

    await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
    await fireEvent.press(screen.getByTestId('signin-whatsapp'));
    await act(async () => { jest.advanceTimersByTime(2500); });
    await act(async () => { jest.advanceTimersByTime(2500); });
    expect(screen.queryByTestId('wa-waiting')).toBeNull();

    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(mockedApi.whatsappLoginStatus).toHaveBeenCalledTimes(2);
    await fireEvent.press(screen.getByTestId('wa-check-retry'));

    expect(mockedApi.whatsappLoginStart).toHaveBeenCalledTimes(1);
    expect(mockedApi.whatsappLoginStatus).toHaveBeenNthCalledWith(3, 'login-poll');
    expect(screen.getByTestId('phone-input')).toBeTruthy();
    expect(screen.getByTestId('login-message').props.children).toContain('مفيش حساب بالرقم ده');
  } finally {
    jest.useRealTimers();
  }
});

test('WhatsApp ignores a slow status response after the user changes the number', async () => {
  jest.useFakeTimers();
  try {
    mockedApi.whatsappLoginStart.mockResolvedValue({ ok: true, loginUrl: 'https://wa.me/201099990000', pollToken: 'slow-poll', expiresMinutes: 10 });
    let finishStatus!: (result: { status: 'expired' }) => void;
    mockedApi.whatsappLoginStatus.mockReturnValueOnce(new Promise((resolve) => { finishStatus = resolve; }));
    jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'en-US' } as never);
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);

    await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
    await fireEvent.press(screen.getByTestId('signin-whatsapp'));
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(mockedApi.whatsappLoginStatus).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('wa-change-number'));
    await act(async () => { finishStatus({ status: 'expired' }); });

    expect(screen.getByTestId('phone-input')).toBeTruthy();
    expect(screen.queryByTestId('login-message')).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
