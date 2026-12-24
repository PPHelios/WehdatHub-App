import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationsScreen } from '../src/screens/NotificationsScreen';
import { api } from '../src/api';
import { t } from '../src/i18n';
import { errorText } from '../src/errors';
import { useToastStore } from '../src/components/Toast';
import { usePushStatus } from '../src/push';

jest.mock('../src/api', () => ({ api: { notificationSettings: jest.fn(), saveNotificationSettings: jest.fn() } }));
jest.mock('../src/push', () => ({ usePushStatus: jest.fn(() => null) }));
const m = api as unknown as { notificationSettings: jest.Mock; saveNotificationSettings: jest.Mock };

const data = {
  kinds: {
    follow_up: { label: { ar: 'المتابعات', en: 'Follow-ups' }, on: true, channel: 'web', frequency: 'immediate', locked: null, urgent: false },
    hot_client: { label: { ar: 'عميل ساخن', en: 'Hot client' }, on: true, channel: 'web', frequency: 'immediate', locked: 'manager', urgent: false },
  },
  reminderMinutes: [60],
  quiet: { enabled: true, start: 22, end: 8 },
  telegramLinked: false,
};
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><NotificationsScreen /></QueryClientProvider>);
const lastBody = () => m.saveNotificationSettings.mock.calls[m.saveNotificationSettings.mock.calls.length - 1][0];

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(usePushStatus).mockReturnValue(null);
  useToastStore.setState({ text: null, bad: false });
});

test('channel and frequency pickers are disabled while the alert is off, and a locked alert cannot be changed', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockResolvedValue(data);
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  const firstChip = () => screen.getAllByRole('button', { name: /الموقع/ })[0];
  expect(firstChip().props.accessibilityState.disabled).toBe(false);
  await fireEvent(screen.getByTestId('on-follow_up'), 'valueChange', false);
  expect(firstChip().props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId('on-hot_client').props.disabled).toBe(true);
});

test('a switch saves at once with only that alert, and the reminders and quiet hours as the server has them', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockResolvedValue(data);
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  await fireEvent(screen.getByTestId('on-follow_up'), 'valueChange', false);
  await waitFor(() => expect(m.saveNotificationSettings).toHaveBeenCalledTimes(1));
  expect(lastBody()).toEqual({
    kinds: { follow_up: { on: false, channel: 'web', frequency: 'immediate' } },
    reminderMinutes: [60],
    quiet: data.quiet,
  });
});

test('a reminder saves at once and nothing else needs the Save button', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockResolvedValue(data);
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  expect(screen.queryByTestId('save-notifications')).toBeNull();
  await fireEvent.press(screen.getByTestId('reminder-30'));
  await waitFor(() => expect(m.saveNotificationSettings).toHaveBeenCalledTimes(1));
  expect(lastBody().reminderMinutes).toEqual([30, 60]);
  expect(lastBody().kinds).toEqual({});
});

test('a failed save puts the switch back and says so', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockRejectedValueOnce(new Error('offline'));
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  await fireEvent(screen.getByTestId('on-follow_up'), 'valueChange', false);
  await waitFor(() => expect(screen.getByTestId('on-follow_up').props.value).toBe(true));
  expect(useToastStore.getState()).toMatchObject({ text: errorText(new Error('offline'), 'ar'), bad: true });
});

test('a failed reminder save takes the reminder back', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockRejectedValueOnce(new Error('offline'));
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('reminder-120'));
  await waitFor(() => expect(screen.getByTestId('reminder-120').props.accessibilityState.checked).toBe(false));
});

test('quiet hours are saved only by their own Save button', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockResolvedValue({ ...data, quiet: { enabled: false, start: 23, end: 8 } });
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('start-plus'));
  await fireEvent(screen.getByTestId('quiet-switch'), 'valueChange', false);
  expect(m.saveNotificationSettings).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('save-quiet'));
  await waitFor(() => expect(m.saveNotificationSettings).toHaveBeenCalledTimes(1));
  expect(lastBody().quiet).toEqual({ enabled: false, start: 23, end: 8 });
});

test('an unsaved quiet-hours edit is not sent by another switch', async () => {
  m.notificationSettings.mockResolvedValue(data);
  m.saveNotificationSettings.mockResolvedValue(data);
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  await fireEvent(screen.getByTestId('quiet-switch'), 'valueChange', false);
  await fireEvent(screen.getByTestId('on-follow_up'), 'valueChange', false);
  await waitFor(() => expect(m.saveNotificationSettings).toHaveBeenCalledTimes(1));
  expect(lastBody().quiet).toEqual(data.quiet);
});

test('only app and website are offered; an old WhatsApp or Telegram choice is saved as both', async () => {
  const old = { ...data, kinds: { follow_up: { ...data.kinds.follow_up, channel: 'whatsapp' } } };
  m.notificationSettings.mockResolvedValue(old);
  m.saveNotificationSettings.mockResolvedValue(data);
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  expect(within(screen.getByTestId('kind-follow_up')).queryByText(/واتساب|WhatsApp|تيليجرام|Telegram/i)).toBeNull();
  await fireEvent(screen.getByTestId('on-follow_up'), 'valueChange', false);
  await waitFor(() => expect(m.saveNotificationSettings).toHaveBeenCalled());
  expect(lastBody().kinds.follow_up.channel).toBe('both');
});

test('agency overdue reminders are shown when the server grants access and save when switched', async () => {
  m.notificationSettings.mockResolvedValue({ ...data, agencyUnitChecks: { enabled: true, locked: false } });
  m.saveNotificationSettings.mockResolvedValue({ ...data, agencyUnitChecks: { enabled: false, locked: false } });
  await wrap();
  await fireEvent(await screen.findByTestId('agency-unit-checks'), 'valueChange', false);
  await waitFor(() => expect(m.saveNotificationSettings).toHaveBeenCalledWith(expect.objectContaining({ agencyUnitChecks: false })));
});

test('a denied push permission shows the settings button, and it opens the phone settings', async () => {
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  jest.mocked(usePushStatus).mockReturnValue('denied');
  m.notificationSettings.mockResolvedValue(data);
  await wrap();
  expect(await screen.findByText(t('ar', 'pushDenied'))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('push-open-settings'));
  expect(open).toHaveBeenCalled();
  open.mockRestore();
});

test('an unavailable build says so without a button, and an active push shows nothing', async () => {
  m.notificationSettings.mockResolvedValue(data);
  jest.mocked(usePushStatus).mockReturnValue('unavailable');
  const { unmount } = await wrap();
  expect(await screen.findByText(t('ar', 'pushUnavailable'))).toBeTruthy();
  expect(screen.queryByTestId('push-open-settings')).toBeNull();
  unmount();
  jest.mocked(usePushStatus).mockReturnValue('on');
  await wrap();
  await waitFor(() => expect(screen.getByTestId('kind-follow_up')).toBeTruthy());
  expect(screen.queryByTestId('push-status')).toBeNull();
});
