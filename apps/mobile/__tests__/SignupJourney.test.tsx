import React from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiClientError } from '@wehdathub/shared';
import { LoginScreen } from '../src/screens/LoginScreen';
import { api } from '../src/api';
import { SAVED_LANG_KEY, useAuth } from '../src/auth';
import { INTRO_KEY, resetIntroForTests } from '../src/firstVisit';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-keychain', () => ({ setGenericPassword: jest.fn().mockResolvedValue(true), getGenericPassword: jest.fn().mockResolvedValue(false), resetGenericPassword: jest.fn(), ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'x' } }));
jest.mock('../src/api', () => ({ api: { trialOptions: jest.fn(), signup: jest.fn(), requestCode: jest.fn(), verifyCode: jest.fn(), setLang: jest.fn() } }));

const mockedApi = api as jest.Mocked<typeof api>;
const tiers = { solo: { enabled: true, days: 14, credits: 80, seats: 1, units: 50 }, team: { enabled: true, days: 14, credits: 200, seats: 5, units: 50 } };
const ok = { ok: true, channel: 'telegram' as const, verifyUrl: 'https://t.me/Wehdat_Hub_bot?start=su_abc', phone: '+201012345678', codeMinutes: 10 };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.removeItem(SAVED_LANG_KEY);
  // A returning install: the first-visit choices are covered in LoginScreen.test.tsx.
  await AsyncStorage.setItem(INTRO_KEY, '1');
  resetIntroForTests();
  useAuth.setState({ status: 'signedOut', token: null, broker: null, agencyName: null });
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'ar-EG' } as never);
  jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  mockedApi.trialOptions.mockResolvedValue({ enabled: true, waAvailable: true, tiers });
});

async function openForm() {
  await render(<LoginScreen />);
  fireEvent.press(await screen.findByTestId('mode-signup'));
  await screen.findByTestId('signup-name');
}
const fill = async (name: string, phone: string) => {
  await fireEvent.changeText(screen.getByTestId('signup-name'), name);
  await fireEvent.changeText(screen.getByTestId('phone-input'), phone);
};

test('team trial: agency name is required, then Telegram opens the verify link and the code logs in to Home', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  mockedApi.signup.mockResolvedValue(ok);
  mockedApi.verifyCode.mockResolvedValue({ token: 'tok', expiresAt: 'x', broker: { id: 1, name: 'Kareem', role: 'owner', lang: 'ar', avatarUrl: null }, agency: { id: 1, name: 'Delta', slug: 'delta', logoUrl: null } } as never);
  await openForm();
  await fireEvent.press(screen.getByTestId('tier-team'));
  await fill('Kareem', '01012345678');
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  expect((await screen.findByTestId('signup-agency-error')).props.children).toBe('اكتب اسم الشركة.');
  expect(mockedApi.signup).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByTestId('signup-agency'), 'Delta');
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  await waitFor(() => expect(mockedApi.signup).toHaveBeenCalledWith(expect.objectContaining({ tier: 'team', agency: 'Delta', channel: 'telegram' })));
  expect(open).toHaveBeenCalledWith(ok.verifyUrl);

  await fireEvent.changeText(await screen.findByTestId('code-input'), '123456');
  await fireEvent.press(screen.getByTestId('verify'));
  await waitFor(() => expect(useAuth.getState().status).toBe('signedIn'));
  expect(useAuth.getState().agencyName).toBe('Delta');
});

test('validation: empty name and bad phone are told plainly and nothing is sent', async () => {
  await openForm();
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  expect((await screen.findByTestId('signup-name-error')).props.children).toBe('اكتب اسمك.');
  await fill('Kareem', '123');
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  expect((await screen.findByTestId('signup-phone-error')).props.children).toBe('اكتب رقم موبايل صحيح.');
  expect(mockedApi.signup).not.toHaveBeenCalled();
});

test.each([
  [409, 'phone_taken', 'الرقم ده متسجل بالفعل. دوس «عندي حساب — دخول».'],
  [409, 'trial_used', 'الرقم ده استخدم التجربة المجانية قبل كده.'],
  [429, 'too_many', 'محاولات كتير. استنى شوية وحاول تاني.'],
  [503, 'telegram_off', 'التسجيل مش متاح دلوقتي. جرب بعد شوية.'],
  [403, 'closed', 'التجربة المجانية مقفولة دلوقتي. جرب بعد شوية.'],
])('signup %i %s shows friendly Arabic and stays on the form', async (status, code, text) => {
  mockedApi.signup.mockRejectedValue(new ApiClientError(status, code));
  await openForm();
  await fill('Kareem', '01012345678');
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  expect(await screen.findByText(text)).toBeTruthy();
  expect(screen.queryByTestId('code-input')).toBeNull();
});

test('English phone sees English text for a taken number', async () => {
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ locale: 'en-US' } as never);
  mockedApi.signup.mockRejectedValue(new ApiClientError(409, 'phone_taken'));
  await openForm();
  await fill('Kareem', '01012345678');
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  expect(await screen.findByText('This number is already registered. Tap "I have an account" to sign in.')).toBeTruthy();
});

test('"how did you hear about us" is one tap, can be undone, and is sent only when chosen', async () => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  mockedApi.signup.mockRejectedValue(new ApiClientError(503, 'x'));
  await openForm();
  await fill('Kareem', '01012345678');
  expect(screen.queryByText('كود دعوة')).toBeNull();
  await fireEvent.press(screen.getByText('فيسبوك'));
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  await waitFor(() => expect(mockedApi.signup).toHaveBeenLastCalledWith(expect.objectContaining({ source: 'facebook' })));
  await waitFor(() => expect(screen.getByTestId('signup-telegram').props.accessibilityState.busy).toBe(false));
  await fireEvent.press(screen.getByText('فيسبوك'));
  await fireEvent.press(screen.getByTestId('signup-telegram'));
  await waitFor(() => expect(mockedApi.signup).toHaveBeenCalledTimes(2));
  expect(mockedApi.signup.mock.calls[1][0]).not.toHaveProperty('source');
});
