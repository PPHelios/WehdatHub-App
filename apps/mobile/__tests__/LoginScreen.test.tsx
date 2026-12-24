import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiClientError } from '@wehdathub/shared';
import { LoginScreen } from '../src/screens/LoginScreen';
import { api } from '../src/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../src/auth';
import { INTRO_KEY, introPending, resetIntroForTests } from '../src/firstVisit';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-keychain', () => ({ setGenericPassword: jest.fn().mockResolvedValue(true), getGenericPassword: jest.fn().mockResolvedValue(false), resetGenericPassword: jest.fn(), ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'x' } }));
jest.mock('../src/api', () => ({
  api: {
    trialOptions: jest.fn(),
    signup: jest.fn(),
    signupStatus: jest.fn(),
    whatsappLoginStart: jest.fn(),
    whatsappLoginStatus: jest.fn(),
    whatsappLoginVerify: jest.fn(),
    signupVerify: jest.fn(),
    setLang: jest.fn(),
    requestCode: jest.fn(),
    verifyCode: jest.fn(),
  },
}));

const mockedApi = api as jest.Mocked<typeof api>;

beforeEach(async () => {
  jest.clearAllMocks();
  // A returning install; the first-visit choices have their own tests at the end.
  await AsyncStorage.setItem(INTRO_KEY, '1');
  resetIntroForTests();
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

test('switches to Start Free Trial, shows trial summary & credits info, and opens WhatsApp with a code box', async () => {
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
  expect(await screen.findByText('You’ll confirm your number with a WhatsApp message.')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(screen.getByTestId('send-code'));
  expect(await screen.findByText('If this number is registered, the code reaches you on Telegram within a minute.')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('login-lang-ar'));
  expect(screen.getByText('لو الرقم ده مسجل، الكود هيوصلك على تيليجرام خلال دقيقة.')).toBeTruthy();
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
      .mockRejectedValueOnce(new ApiClientError(0, 'network'))
      .mockRejectedValueOnce(new ApiClientError(0, 'network'))
      .mockResolvedValueOnce({ status: 'not_found' });
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);

    await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
    await fireEvent.press(screen.getByTestId('signin-whatsapp'));
    await act(async () => { jest.advanceTimersByTime(5000); });
    await act(async () => { jest.advanceTimersByTime(5000); });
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

async function startWaSignIn() {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  mockedApi.whatsappLoginStart.mockResolvedValue({ ok: true, loginUrl: 'https://wa.me/201099990000', pollToken: 'code-poll', expiresMinutes: 15 });
  await render(<LoginScreen />);
  await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
  await fireEvent.press(await screen.findByTestId('signin-whatsapp'));
}
const tick = (ms = 5000) => act(async () => { jest.advanceTimersByTime(ms); });
const messageText = () => screen.getByTestId('login-message').props.children;

test('WhatsApp status never signs in; wrong number, then code sent, wrong code, and the right code signs in', async () => {
  jest.useFakeTimers();
  try {
    useAuth.setState({ status: 'signedOut', token: null, broker: null, agencyName: null });
    mockedApi.whatsappLoginStatus.mockResolvedValueOnce({ status: 'mismatch' }).mockResolvedValue({ status: 'code_sent' });
    mockedApi.whatsappLoginVerify
      .mockRejectedValueOnce(new ApiClientError(401, 'invalid_code'))
      .mockResolvedValueOnce({ status: 'verified', token: 'tok', expiresAt: 'x', broker: { id: 1, name: 'K', role: 'owner', lang: 'ar', avatarUrl: null }, agency: { id: 1, name: 'Delta', slug: 'delta', logoUrl: null } } as never);
    await startWaSignIn();
    await tick();
    expect(messageText()).toBe('الرسالة جت من رقم تاني. ابعتها من الرقم اللي كتبته.');
    await tick();
    expect(messageText()).toBe('بعتنالك الكود على واتساب. صالح 10 دقايق.');
    await tick(30000);
    expect(mockedApi.whatsappLoginStatus).toHaveBeenCalledTimes(2);
    expect(useAuth.getState().status).toBe('signedOut');

    await fireEvent.changeText(screen.getByTestId('code-input'), '111111');
    await fireEvent.press(screen.getByTestId('verify'));
    expect(messageText()).toBe('الكود مش صح. راجعه وجرّب تاني.');
    await fireEvent.changeText(screen.getByTestId('code-input'), '١٢٣٤٥٦');
    await fireEvent.press(screen.getByTestId('verify'));
    expect(mockedApi.whatsappLoginVerify).toHaveBeenLastCalledWith('code-poll', '123456');
    expect(useAuth.getState().status).toBe('signedIn');
  } finally {
    jest.useRealTimers();
  }
});

test('WhatsApp status waits out Retry-After, then the monthly limit ends the request', async () => {
  jest.useFakeTimers();
  try {
    mockedApi.whatsappLoginStatus.mockRejectedValueOnce(new ApiClientError(429, 'too_many', 60)).mockResolvedValue({ status: 'capped' });
    await startWaSignIn();
    await tick();
    await tick(55000);
    expect(mockedApi.whatsappLoginStatus).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('login-message')).toBeNull();
    await tick();
    expect(messageText()).toBe('واتساب مش متاح دلوقتي.');
    expect(screen.queryByTestId('code-input')).toBeNull();
    expect(screen.getByTestId('wa-retry')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

describe('first visit', () => {
  beforeEach(async () => {
    jest.useRealTimers();
    await AsyncStorage.removeItem(INTRO_KEY);
    resetIntroForTests();
  });

  it('shows the trial and sign-in choices once, then each takes one tap to its form', async () => {
    await render(<LoginScreen />);
    expect(await screen.findByTestId('intro-choices')).toBeTruthy();
    expect(screen.queryByTestId('phone-input')).toBeNull();
    expect(screen.getByTestId('login-lang')).toBeTruthy();
    fireEvent.press(screen.getByTestId('intro-trial'));
    expect(await screen.findByTestId('signup-name')).toBeTruthy();
    // Back returns to the choices for this visit.
    fireEvent.press(screen.getByTestId('intro-back'));
    expect(await screen.findByTestId('intro-choices')).toBeTruthy();
    fireEvent.press(screen.getByTestId('intro-signin'));
    expect(await screen.findByTestId('phone-input')).toBeTruthy();
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith(INTRO_KEY, '1'));
  });

  it('is not shown again on the next launch, or after a remount in the same run', async () => {
    await render(<LoginScreen />);
    await screen.findByTestId('intro-choices');
    // Same run (a remount) and the next launch both read "seen".
    expect(await introPending()).toBe(false);
    resetIntroForTests();
    expect(await introPending()).toBe(false);
  });

  it('without an open trial only sign-in is offered', async () => {
    mockedApi.trialOptions.mockResolvedValue({ enabled: false, waAvailable: false, tiers: { solo: { enabled: false, days: 0, credits: 0, seats: 0, units: 0 }, team: { enabled: false, days: 0, credits: 0, seats: 0, units: 0 } } });
    await render(<LoginScreen />);
    await screen.findByTestId('intro-choices');
    expect(screen.queryByTestId('intro-trial')).toBeNull();
    expect(screen.getByTestId('intro-signin')).toBeTruthy();
  });

  it('a storage failure goes straight to sign-in', async () => {
    const get = AsyncStorage.getItem as jest.Mock;
    const real = get.getMockImplementation();
    get.mockImplementation(async (k: string) => { if (k === INTRO_KEY) throw new Error('disk'); return real ? real(k) : null; });
    await render(<LoginScreen />);
    get.mockImplementation(real);
    expect(await screen.findByTestId('phone-input')).toBeTruthy();
    expect(screen.queryByTestId('intro-choices')).toBeNull();
  });
});

describe('channels that work right now', () => {
  const tiers = { solo: { enabled: true, days: 14, credits: 80, seats: 1, units: 50 }, team: { enabled: true, days: 14, credits: 200, seats: 5, units: 50 } };
  const options = (waAvailable: boolean, tgAvailable: boolean) => mockedApi.trialOptions.mockResolvedValue({ enabled: true, waAvailable, tgAvailable, tiers });

  it.each([[true, true], [false, true], [true, false]])('WhatsApp %s, Telegram %s: sign-in and sign-up show only those', async (wa, tg) => {
    options(wa, tg);
    await render(<LoginScreen />);
    const start = await screen.findByTestId('mode-signup');
    expect(Boolean(screen.queryByTestId('signin-whatsapp'))).toBe(wa);
    expect(Boolean(screen.queryByTestId('send-code'))).toBe(tg);
    await fireEvent.press(start);
    expect(Boolean(screen.queryByTestId('signup-whatsapp'))).toBe(wa);
    expect(Boolean(screen.queryByTestId('signup-telegram'))).toBe(tg);
  });

  it('with neither, it says sign-in is paused and offers no dead button', async () => {
    options(false, false);
    await render(<LoginScreen />);
    expect(await screen.findByText('الدخول والتسجيل واقفين مؤقتًا. جرّب كمان شوية.')).toBeTruthy();
    for (const id of ['mode-signup', 'send-code', 'signin-whatsapp']) expect(screen.queryByTestId(id)).toBeNull();
  });

  it('WhatsApp going off mid sign-up moves on to Telegram with the same details', async () => {
    options(true, true);
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    mockedApi.signup.mockRejectedValueOnce(new ApiClientError(503, 'whatsapp_off'));
    await render(<LoginScreen />);
    await fireEvent.press(await screen.findByTestId('mode-signup'));
    await fireEvent.changeText(screen.getByTestId('signup-name'), 'Kareem');
    await fireEvent.changeText(screen.getByTestId('phone-input'), '01012345678');
    options(false, true);
    await fireEvent.press(screen.getByTestId('signup-whatsapp'));
    await waitFor(() => expect(screen.queryByTestId('signup-whatsapp')).toBeNull());
    mockedApi.signup.mockResolvedValue({ ok: true, channel: 'telegram', verifyUrl: 'https://t.me/x?start=su_1', phone: '+201012345678', codeMinutes: 5 });
    await fireEvent.press(screen.getByTestId('signup-telegram'));
    await waitFor(() => expect(mockedApi.signup).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Kareem', phone: '01012345678', channel: 'telegram' })));
  });
});
