import { Linking } from 'react-native';
import notifee, { AndroidImportance, AndroidVisibility, EventType, type Event } from '@notifee/react-native';
import { PALETTE } from '@wehdathub/shared';
import { api } from './api';
import { useAuth } from './auth';
import { waNumber } from './components/ContactRow';
import { leaveSample } from './sample';

/**
 * A new lead for the person who holds it arrives as a quiet message the app shows itself, with two buttons: Call and
 * "I reached them". Only the lead's ref and the button words come in the message; the client's name and number are
 * fetched with the broker's own session when a button is pressed. Android controls whether the title and body are visible when locked.
 */
export interface LeadAlert { ref: string; url: string; title: string; body: string; call: string; reached: string; nid?: string }

const CHANNEL = 'new-leads';

export function leadAlertOf(data: Record<string, unknown> | undefined): LeadAlert | null {
  if (!data || data.kind !== 'lead_alert') return null;
  const ref = String(data.ref ?? '');
  if (!/^[A-Za-z0-9-]{1,40}$/.test(ref)) return null;
  const s = (k: string) => (typeof data[k] === 'string' ? (data[k] as string) : '');
  return { ref, url: s('url'), title: s('title'), body: s('body'), call: s('call') || 'Call', reached: s('reached') || 'I reached them', ...(s('nid') ? { nid: s('nid') } : {}) };
}

export async function showLeadAlert(a: LeadAlert): Promise<void> {
  try {
    const channelId = await notifee.createChannel({ id: CHANNEL, name: 'ليدز جديدة · New leads', importance: AndroidImportance.HIGH, visibility: AndroidVisibility.PRIVATE, sound: 'default' });
    await notifee.displayNotification({
      id: `lead-${a.ref}`,
      title: a.title,
      body: a.body || undefined,
      data: { ref: a.ref, url: a.url, ...(a.nid ? { nid: a.nid } : {}) },
      android: {
        channelId,
        // Android draws the status bar icon from the alpha alone, so it needs the white mark, not the launcher icon.
        smallIcon: 'ic_notification',
        color: PALETTE.light['action-1'],
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PRIVATE,
        sound: 'default',
        pressAction: { id: 'default', launchActivity: 'default' },
        actions: [
          { title: a.call, pressAction: { id: 'call', launchActivity: 'default' } },
          { title: a.reached, pressAction: { id: 'reached' } },
        ],
      },
    });
  } catch {
    /* the phone refused: the inbox still has it */
  }
}

/** What the app does once it is open after a press: call the lead, or open it. Kept until the app is ready to act. */
type Pending = { action: 'call' | 'open'; ref: string; url: string; nid?: string };
let pending: Pending | null = null;

/** "I reached them" from the alert: saved with the lead's current version, the alert closes. A failure leaves the alert. */
async function markReached(ref: string, notificationId?: string) {
  if (!useAuth.getState().token) await useAuth.getState().restore();
  if (!useAuth.getState().token) return;
  const { lead } = await api.lead(ref);
  await api.leadContacted(ref, lead.version);
  if (notificationId) await notifee.cancelNotification(notificationId);
}

/** Presses on a lead alert, in the background or the foreground. */
export async function onLeadAlertEvent({ type, detail }: Event): Promise<void> {
  if (type !== EventType.PRESS && type !== EventType.ACTION_PRESS) return;
  const ref = String(detail.notification?.data?.ref ?? '');
  if (!ref) return;
  // A press on a real alert belongs to the real account.
  leaveSample();
  const url = String(detail.notification?.data?.url ?? '');
  const nid = String(detail.notification?.data?.nid ?? '');
  const id = detail.pressAction?.id;
  if (id === 'reached') {
    await markReached(ref, detail.notification?.id).then(() => (nid ? api.notificationRead(nid) : undefined)).catch(() => undefined);
    return;
  }
  pending = { action: id === 'call' ? 'call' : 'open', ref, url, ...(nid ? { nid } : {}) };
}

/** On opening the app: an alert's press that started it (cold start) or one made while it was in the background. */
export async function takePendingLeadAlert(): Promise<Pending | null> {
  if (!pending) {
    const first = await notifee.getInitialNotification().catch(() => null);
    const ref = String(first?.notification?.data?.ref ?? '');
    if (first && ref) pending = { action: first.pressAction?.id === 'call' ? 'call' : 'open', ref, url: String(first.notification?.data?.url ?? ''), ...(first.notification?.data?.nid ? { nid: String(first.notification.data.nid) } : {}) };
  }
  const p = pending;
  pending = null;
  return p;
}

/** Call: the dialer opens with the lead's number, fetched now with the broker's session. */
export async function callLead(ref: string): Promise<void> {
  const { lead } = await api.lead(ref);
  const phone = lead.phones?.[0];
  if (phone) await Linking.openURL(`tel:+${waNumber(phone)}`);
}
