import { act, renderHook } from '@testing-library/react-native';
import { getInitialNotification, onNotificationOpenedApp, onMessage, requestPermission, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { screenFor, startFirebase, startPush, usePushStatus } from '../src/push';

jest.mock('../src/api', () => ({ api: { registerDevice: jest.fn().mockResolvedValue(undefined), removeDevice: jest.fn() } }));

test('an alert opens the lead or the unit it names, and nothing else', () => {
  expect(screenFor('/app/leads/L-0042')).toEqual({ name: 'Lead', params: { ref: 'L-0042' } });
  // A showing reminder opens the lead itself, not the booking form.
  expect(screenFor('/app/leads/L-0042#viewing')).toEqual({ name: 'Lead', params: { ref: 'L-0042' } });
  expect(screenFor('/app/units/NH-V12')).toEqual({ name: 'Unit', params: { code: 'NH-V12' } });
  expect(screenFor('/app/leads?tab=overdue')).toEqual({ name: 'LeadsList', params: { tab: 'overdue' } });
  expect(screenFor('/app/leads?broker=none')).toEqual({ name: 'LeadsList', params: { broker: 'none' } });
  expect(screenFor('/app/cold-calls/abc-1')).toEqual({ name: 'ColdCallSheet', params: { id: 'abc-1' } });
  expect(screenFor('/app/review')).toEqual({ name: 'ReviewList', params: undefined });
  expect(screenFor('/app/deals/D-0007')).toEqual({ name: 'Deals', params: { moneyRef: 'D-0007' } });
  expect(screenFor('/app/links?focus=compare%3Aabc123&status=opened&q=old')).toEqual({ name: 'Links', params: { focus: 'compare:abc123' } });
  expect(screenFor('/app/links?q=%E0%A4')).toEqual({ name: 'Links', params: {} });
  expect(screenFor('/app/links')).toEqual({ name: 'Links', params: {} });
  expect(screenFor('/app/links?status=opened&q=NH-V12')).toEqual({ name: 'Links', params: { opened: true, search: 'NH-V12' } });
  expect(screenFor('/app/links?q=PUB+1&days=30')).toEqual({ name: 'Links', params: { search: 'PUB 1', days: 30 } });
  expect(screenFor('/app/compare')).toEqual({ name: 'Compare', params: undefined });
  expect(screenFor('/app/searches')).toEqual({ name: 'SavedSearches', params: undefined });
  expect(screenFor('/app/catalogue/projects/proj-1')).toEqual({ name: 'Project', params: { id: 'proj-1', name: '' } });
  expect(screenFor('/app/catalogue/projects/proj-1/sheets/sh-2')).toEqual({ name: 'PriceSheet', params: { projectId: 'proj-1', sheetId: 'sh-2' } });
  expect(screenFor('/app/owners/11111111-2222-3333-4444-555555555555')).toEqual({ name: 'Owner', params: { id: '11111111-2222-3333-4444-555555555555', name: '' } });
  expect(screenFor('/app/notifications')).toEqual({ name: 'Inbox', params: undefined });
  expect(screenFor('/app/usage#plan')).toEqual({ name: 'Usage', params: undefined });
  expect(screenFor('/app/dashboard?days=7')).toEqual({ name: 'Dashboard', params: undefined });
  expect(screenFor(undefined)).toBeNull();
});

test('Firebase stays off when the server has no identifiers', async () => {
  expect(await startFirebase(null)).toBe(false);
  expect(await startFirebase(undefined)).toBe(false);
  const one = { apiKey: 'k', appId: 'a', projectId: 'p', messagingSenderId: 's' };
  expect(await startFirebase({ android: one, ios: one })).toBe(true);
});

test('a refused permission is recorded, so the Notifications screen can say alerts are off', async () => {
  jest.mocked(requestPermission).mockResolvedValueOnce(0);
  const { result } = await renderHook(() => usePushStatus());
  await act(async () => { await startPush(jest.fn(), jest.fn()); });
  expect(result.current).toBe('denied');
});

test('a foreground alert delivers its message and target without opening the screen', async () => {
  const open = jest.fn();
  const received = jest.fn();
  const stop = await startPush(open, received);
  const [, onForeground] = jest.mocked(onMessage).mock.calls[0];
  await onForeground({
    notification: { title: 'New lead', body: 'Assigned to you' },
    data: { url: '/app/leads/L-0042' },
  });

  expect(received).toHaveBeenCalledWith('New lead: Assigned to you', { name: 'Lead', params: { ref: 'L-0042' } });
  expect(open).not.toHaveBeenCalled();
  stop();
});

test('a read on another device clears the tray at 0 and sets the icon number otherwise; it is never shown as an alert', async () => {
  const notifee = jest.requireMock('@notifee/react-native').default;
  const received = jest.fn();
  await startPush(jest.fn(), received);
  const onForeground = jest.mocked(onMessage).mock.calls.at(-1)![1];
  await onForeground({ data: { kind: 'read_sync', unread: '3' } });
  expect(notifee.setBadgeCount).toHaveBeenLastCalledWith(3);
  await onForeground({ data: { kind: 'read_sync', unread: '0' } });
  expect(notifee.cancelAllNotifications).toHaveBeenCalled();
  expect(notifee.setBadgeCount).toHaveBeenLastCalledWith(0);
  expect(received).not.toHaveBeenCalled();
  const background = jest.mocked(setBackgroundMessageHandler).mock.calls.at(-1)![1];
  await background({ data: { kind: 'read_sync', unread: '2' } });
  expect(notifee.setBadgeCount).toHaveBeenLastCalledWith(2);
});

test('owner alerts open the matching owner page, and only their own addresses', () => {
  const tab = (screen: string, filter?: string) => ({ name: 'Tabs', params: { screen, params: { filter, at: expect.any(Number) } } });
  expect(screenFor('https://x.test/app/owner')).toEqual(tab('OwnerToday'));
  expect(screenFor('/app/owner?tab=problems')).toEqual(tab('OwnerProblems'));
  expect(screenFor('/app/owner?tab=reports')).toEqual(tab('OwnerProblems', 'reports'));
  expect(screenFor('/app/owner?tab=money')).toEqual(tab('OwnerMoney'));
  expect(screenFor('/app/owner?tab=agencies')).toEqual(tab('OwnerAgencies'));
  expect(screenFor('/app/owner?tab=growth')).toEqual({ name: 'OwnerGrowth', params: undefined });
  expect(screenFor('/app/owner?tab=map')).toEqual(tab('OwnerToday'));
  expect(screenFor('/app/owner/agencies/0b1c-22')).toEqual({ name: 'OwnerAgency', params: { id: '0b1c-22' } });
  expect(screenFor('/app/owners')).toBeNull();
  expect(screenFor('/app/owners/5')).toBeNull();
});

test('cold and warm push taps keep the exact sent link target', async () => {
  const open = jest.fn();
  const mark = jest.fn();
  jest.mocked(getInitialNotification).mockResolvedValueOnce({ data: { url: '/app/links?focus=offer%3Afirst-uuid', nid: '10' } } as never);
  const stop = await startPush(open, jest.fn(), mark);
  expect(open).toHaveBeenCalledWith({ name: 'Links', params: { focus: 'offer:first-uuid' } });
  const tap = jest.mocked(onNotificationOpenedApp).mock.calls.at(-1)![1];
  tap({ data: { url: '/app/links?focus=unit%3Asecond-hash', nid: '11' } } as never);
  expect(open).toHaveBeenLastCalledWith({ name: 'Links', params: { focus: 'unit:second-hash' } });
  expect(mark.mock.calls).toEqual([['10'], ['11']]);
  stop();
});
