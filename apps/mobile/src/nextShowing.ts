import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance, AuthorizationStatus, TriggerType } from '@notifee/react-native';
import { AR_LOCALE, PALETTE } from '@wehdathub/shared';
import type { ApiSlot, ApiViewing, Lang } from '@wehdathub/shared';
import { t } from './i18n';

/**
 * The signed-in person's next showing as live info outside the app: the Dynamic Island and lock screen on iPhone, a
 * countdown notification that stays on Android. It starts two hours before and ends an hour after the start.
 * It can be read on a locked phone, so it holds the place and the unit code, never the client's name or number.
 */
export interface LiveShowing { id: string; startsAt: number; title: string; detail: string; started: string; url: string; lang: Lang }

export const LEAD_MS = 2 * 3600_000;
export const AFTER_MS = 3600_000;
const KEY = 'wehdathub.nextShowing';
const ID = 'next-showing';
const CHANNEL = 'next-showing';

type NativeLive = { show: (s: LiveShowing & { opensAt: number }) => Promise<boolean>; end: () => Promise<void> };
const native = () => (NativeModules as { NextShowing?: NativeLive }).NextShowing;

const clock = (ms: number, lang: Lang) => new Date(ms).toLocaleTimeString(lang === 'ar' ? AR_LOCALE : 'en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit', hour12: true });

/** The nearest showing that is not over. `mine` (a team lead sees the team's showings too) keeps only the person's own. */
export function pickNext(items: readonly ApiViewing[], lang: Lang, now: number, mine?: readonly ApiSlot[]): LiveShowing | null {
  const own = mine && new Set(mine.filter((s) => s.kind === 'showing').map((s) => `${s.leadRef}@${Date.parse(s.at)}`));
  const next = items
    .map((v) => ({ v, at: Date.parse(v.startsAt) }))
    .filter(({ v, at }) => at + AFTER_MS > now && (!own || own.has(`${v.leadRef}@${at}`)))
    .sort((a, b) => a.at - b.at)[0];
  if (!next) return null;
  const { v, at } = next;
  const time = clock(at, lang);
  return {
    id: v.id,
    startsAt: at,
    title: `${t(lang, 'nextShowing')} · ${time}`,
    detail: [v.place, v.unitCode].filter(Boolean).join(' · '),
    started: t(lang, 'nextShowingStarted'),
    url: `wehdathub://leads/${v.leadRef}`,
    lang,
  };
}

async function putAndroid(s: LiveShowing, now: number): Promise<void> {
  // Not allowed yet (the question comes after sign-in): fail, so the next refresh tries again.
  if ((await notifee.getNotificationSettings()).authorizationStatus === AuthorizationStatus.DENIED) throw new Error('notifications are off');
  const opensAt = s.startsAt - LEAD_MS;
  const end = s.startsAt + AFTER_MS;
  const from = Math.max(now, opensAt);
  // Low importance: it stands in the shade with no sound, the reminders the server sends are the alerts.
  const channelId = await notifee.createChannel({ id: CHANNEL, name: 'المعاينة الجاية · Next showing', importance: AndroidImportance.LOW });
  const notification = {
    id: ID,
    title: s.title,
    body: s.detail || undefined,
    data: { ref: s.url.split('/').pop() ?? '', url: s.url },
    android: {
      channelId,
      smallIcon: 'ic_notification',
      color: PALETTE.light['action-1'],
      ongoing: true,
      autoCancel: false,
      onlyAlertOnce: true,
      showTimestamp: true,
      showChronometer: true,
      chronometerDirection: 'down' as const,
      timestamp: s.startsAt,
      timeoutAfter: end - from,
      pressAction: { id: 'default', launchActivity: 'default' },
    },
  };
  await notifee.cancelNotification(ID);
  if (opensAt > now) await notifee.createTriggerNotification(notification, { type: TriggerType.TIMESTAMP, timestamp: opensAt });
  else await notifee.displayNotification(notification);
}

const put = async (s: LiveShowing, now: number) => {
  if (Platform.OS === 'android') await putAndroid(s, now);
  // false: iPhone cannot plan it this early, so fail and the next refresh asks again.
  else if ((await native()?.show({ ...s, opensAt: s.startsAt - LEAD_MS })) === false) throw new Error('too early');
};

let last = '';

/** Shows, plans or replaces the live info; null takes it away. The same showing again changes nothing (one the person closed stays closed). */
export async function setNextShowing(s: LiveShowing | null, now = Date.now()): Promise<void> {
  const next = s ? JSON.stringify(s) : 'none';
  if (next === last) return;
  last = next;
  try {
    if (Platform.OS === 'android' && s && (await AsyncStorage.getItem(KEY)) === next) return;
    if (s) {
      await put(s, now);
      await AsyncStorage.setItem(KEY, next);
      return;
    }
    await AsyncStorage.removeItem(KEY);
    if (Platform.OS === 'android') await notifee.cancelNotification(ID);
    else await native()?.end();
  } catch {
    // The phone refused: the calendar still has it. Try again at the next refresh.
    last = '';
  }
}

/** After the tray was cleared (everything was read): the countdown is not a message, so it comes back. */
export async function restoreNextShowing(now = Date.now()): Promise<void> {
  if (Platform.OS !== 'android') return;
  const raw = await AsyncStorage.getItem(KEY);
  const s = raw ? (JSON.parse(raw) as LiveShowing) : null;
  if (s && s.startsAt + AFTER_MS > now) await putAndroid(s, now);
}
