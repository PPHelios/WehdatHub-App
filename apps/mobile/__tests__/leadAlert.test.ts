import notifee from '@notifee/react-native';
import { leadAlertOf, onLeadAlertEvent, showLeadAlert, takePendingLeadAlert } from '../src/leadAlert';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { lead: jest.fn().mockResolvedValue({ lead: { version: 4, phones: ['01012345678'] } }), leadContacted: jest.fn().mockResolvedValue({}) } }));
jest.mock('../src/auth', () => ({ useAuth: { getState: () => ({ token: 't', restore: jest.fn() }) } }));

const data = { kind: 'lead_alert', ref: 'L-0007', url: '/app/leads/L-0007', title: '🔔 New lead', body: '', call: 'Call', reached: 'I reached them' };

test('a lead alert shows with Call and I reached them; other messages are not lead alerts', async () => {
  expect(leadAlertOf({ url: '/app/leads' })).toBeNull();
  expect(leadAlertOf({ ...data, ref: '../x y' })).toBeNull();
  await showLeadAlert(leadAlertOf(data)!);
  const shown = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
  expect(shown.android.actions.map((a: { title: string }) => a.title)).toEqual(['Call', 'I reached them']);
  expect(shown.android.smallIcon).toBe('ic_notification');
  expect(notifee.createChannel).toHaveBeenCalledWith(expect.objectContaining({ importance: 4, visibility: 0, sound: 'default' }));
  expect(shown.android).toEqual(expect.objectContaining({ importance: 4, visibility: 0, sound: 'default' }));
  expect(shown.data).toEqual({ ref: 'L-0007', url: '/app/leads/L-0007' });
});

test('I reached them saves with the current version and closes the alert; Call waits for the app to open', async () => {
  await onLeadAlertEvent({ type: 2, detail: { pressAction: { id: 'reached' }, notification: { id: 'lead-L-0007', data } } } as never);
  expect(api.leadContacted).toHaveBeenCalledWith('L-0007', 4);
  expect(notifee.cancelNotification).toHaveBeenCalledWith('lead-L-0007');
  await onLeadAlertEvent({ type: 2, detail: { pressAction: { id: 'call' }, notification: { id: 'lead-L-0007', data } } } as never);
  expect(await takePendingLeadAlert()).toEqual({ action: 'call', ref: 'L-0007', url: '/app/leads/L-0007' });
  expect(await takePendingLeadAlert()).toBeNull();
});
