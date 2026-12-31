import { useSyncExternalStore } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { getApps, initializeApp } from '@react-native-firebase/app';
import { getCrashlytics, recordError, setAttribute, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';
import { fixLabel } from './hotUpdater';
import { getInitialNotification, getMessaging, getToken, onMessage, onNotificationOpenedApp, onTokenRefresh, requestPermission, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, AndroidVisibility } from '@notifee/react-native';
import type { AppConfig, LeadTab } from '@wehdathub/shared';
import { api } from './api';
import { forgetPushToken, pushToken, pushTokenForgotten, setPushToken } from './pushToken';
import { applyReadSync } from './tray';
import { leadAlertOf, showLeadAlert } from './leadAlert';
import { ownerPlace, type OwnerPlace } from './ownerDash';
import { paymentPlace, type PaymentPlace } from './navFromServer';

export type Screen =
  | { name: 'Lead'; params: { ref: string } }
  | { name: 'Unit'; params: { code: string } }
  | { name: 'LeadsList'; params: { tab?: LeadTab; broker?: string } }
  | { name: 'Calendar'; params: { tomorrow?: boolean } }
  | { name: 'ColdCallSheet'; params: { id: string } }
  | { name: 'Deals'; params: { moneyRef?: string } }
  | { name: 'Inbox'; params: undefined }
  | { name: 'Usage'; params: undefined }
  | { name: 'Dashboard'; params: undefined }
  | { name: 'Leases'; params: undefined }
  | { name: 'Sources'; params: undefined }
  | { name: 'ReviewList'; params: undefined }
  | { name: 'Links'; params: { search?: string; opened?: boolean; days?: number } }
  | { name: 'Compare'; params: undefined }
  | { name: 'SavedSearches'; params: undefined }
  | { name: 'Owner'; params: { id: string; name: string } }
  | { name: 'Project'; params: { id: string; name: string } }
  | { name: 'PriceSheet'; params: { projectId: string; sheetId: string } }
  | { name: 'SupportTicket'; params: { id: number } }
  | { name: 'OwnerSupport'; params: undefined }
  | PaymentPlace
  | OwnerPlace;

/** The screen an alert opens, from the address the server puts in it (a lead ref or a unit code). */
export function screenFor(url: unknown): Screen | null {
  const s = typeof url === 'string' ? url : '';
  const supportTicket = /\/app\/support\/(\d{1,12})(?:[/?#]|$)/.exec(s);
  if (supportTicket) return { name: 'SupportTicket', params: { id: Number(supportTicket[1]) } };
  if (/\/app\/owner\?[^#]*\btab=support\b/.test(s)) return { name: 'OwnerSupport', params: undefined };
  const owner = ownerPlace(s);
  if (owner) return owner;
  const payment = paymentPlace(s);
  if (payment) return payment;
  const lead = /\/leads?\/(L-\d{3,})/i.exec(s);
  if (lead) return { name: 'Lead', params: { ref: lead[1].toUpperCase() } };
  const unit = /\/units?\/([A-Za-z0-9][A-Za-z0-9-]{0,39})(?:[/?#]|$)/.exec(s);
  if (unit) return { name: 'Unit', params: { code: unit[1] } };
  if (/\/calendar(?:\?tomorrow=(1))?(?:[&#]|$)/.test(s)) {
    return { name: 'Calendar', params: /\?tomorrow=1(?:[&#]|$)/.test(s) ? { tomorrow: true } : {} };
  }
  if (/\/leads\?overdue=1(?:[&#]|$)/.test(s)) return { name: 'LeadsList', params: { tab: 'overdue' as LeadTab } };
  if (/\/leads\?broker=none(?:[&#]|$)/.test(s)) return { name: 'LeadsList', params: { broker: 'none' } };
  // Grouped reminders (a lead list), cold call callbacks and deal alerts.
  const list = /\/leads(?:\?tab=([a-z_]{1,30}))?(?:[&#]|$)/.exec(s);
  if (list) return { name: 'LeadsList', params: list[1] ? { tab: list[1] as LeadTab } : {} };
  const sheet = /\/cold-calls\/([A-Za-z0-9-]{1,60})(?:[/?#]|$)/.exec(s);
  if (sheet) return { name: 'ColdCallSheet', params: { id: sheet[1] } };
  const priceSheet = /\/app\/catalogue\/projects\/([A-Za-z0-9-]{1,60})\/sheets\/([A-Za-z0-9-]{1,60})(?:[/?#]|$)/.exec(s);
  if (priceSheet) return { name: 'PriceSheet', params: { projectId: priceSheet[1], sheetId: priceSheet[2] } };
  const project = /\/app\/catalogue\/projects\/([A-Za-z0-9-]{1,60})(?:[/?#]|$)/.exec(s);
  if (project) return { name: 'Project', params: { id: project[1], name: '' } };
  const ownerRow = /\/app\/owners\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(s);
  if (ownerRow) return { name: 'Owner', params: { id: ownerRow[1], name: '' } };
  const links = /\/app\/links(?:\?([^#]*))?(?:#.*)?$/.exec(s);
  if (links) {
    const query = links[1] ?? '';
    const q = /(?:^|&)q=([^&]+)/.exec(query)?.[1];
    const search = q ? decodeURIComponent(q.replace(/\+/g, ' ')) : undefined;
    const opened = /(?:^|&)status=opened(?:&|$)/.test(query) || undefined;
    const daysMatch = /(?:^|&)days=(7|30|90)(?:&|$)/.exec(query)?.[1];
    const days = daysMatch ? Number(daysMatch) : undefined;
    return { name: 'Links', params: { ...(search ? { search } : {}), ...(opened ? { opened } : {}), ...(days ? { days } : {}) } };
  }
  if (/\/app\/compare(?:[/?#]|$)/.test(s)) return { name: 'Compare', params: undefined };
  if (/\/app\/searches(?:[/?#]|$)/.test(s)) return { name: 'SavedSearches', params: undefined };
  const deal = /\/deals\/(D-\d+)/i.exec(s);
  if (deal) return { name: 'Deals', params: { moneyRef: deal[1].toUpperCase() } };
  const page = /\/app\/(notifications|usage|dashboard|leases|sources)(?:[?#]|$)/.exec(s);
  if (page) return { name: ({ notifications: 'Inbox', usage: 'Usage', dashboard: 'Dashboard', leases: 'Leases', sources: 'Sources' } as const)[page[1] as 'notifications'], params: undefined };
  if (/\/app\/review(?:[?#]|$)/.test(s)) return { name: 'ReviewList', params: undefined };
  return null;
}

/** 'on': alerts reach this phone. 'denied': the person said no. 'failed': permission granted but device registration failed. 'unavailable': this build cannot send them. null: not known yet, nothing to say. */
export type PushStatus = 'on' | 'denied' | 'unavailable' | 'failed';
let pushState: PushStatus | null = null;
const pushListeners = new Set<() => void>();
function setPushStatus(next: PushStatus) {
  pushState = next;
  pushListeners.forEach((l) => l());
}
/** The phone's alert status, for the Notifications screen to show when alerts are off. */
export function usePushStatus(): PushStatus | null {
  return useSyncExternalStore((cb) => { pushListeners.add(cb); return () => pushListeners.delete(cb); }, () => pushState);
}

/** Starts Firebase from the identifiers the server sends. Returns false when they are missing, so everything stays off. */
export async function startFirebase(cfg: AppConfig['firebase']): Promise<boolean> {
  try {
    const mine = cfg?.[Platform.OS === 'ios' ? 'ios' : 'android'];
    if (!mine) return setUnavailable();
    if (!getApps().length) await initializeApp(mine);
    return true;
  } catch {
    return setUnavailable();
  }
}

function setUnavailable(): false {
  setPushStatus('unavailable');
  return false;
}

let crashReportingStarted = false;

export async function startCrashReports() {
  if (crashReportingStarted) return;
  crashReportingStarted = true;
  try {
    const c = getCrashlytics();
    await setCrashlyticsCollectionEnabled(c, true);
    await setAttribute(c, 'quick_fix', fixLabel() ?? 'none');
    const previous = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: Error, fatal?: boolean) => void; setGlobalHandler(h: (e: Error, fatal?: boolean) => void): void } }).ErrorUtils;
    if (previous) {
      const old = previous.getGlobalHandler();
      previous.setGlobalHandler((e, fatal) => {
        try {
          recordError(c, e);
        } catch {
          // Reporting must never break the app.
        }
        old(e, fatal);
      });
    }
  } catch {
    crashReportingStarted = false;
  }
}

async function allowed(): Promise<boolean> {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const r = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }
  const status = await requestPermission(getMessaging());
  return status === 1 || status === 2; // authorized or provisional
}

async function registerToken(t: string): Promise<boolean> {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  setPushToken(t);
  try {
    await api.registerDevice(t, platform);
    setPushStatus('on');
    return true;
  } catch {
    setPushStatus('failed');
    return false;
  }
}

/** Retries registering this phone's push token with the server after a failed registration. */
export async function retryPushRegistration(): Promise<boolean> {
  try {
    const token = pushToken() || await getToken(getMessaging());
    if (!token) { setPushStatus('unavailable'); return false; }
    return await registerToken(token);
  } catch {
    setPushStatus('failed');
    return false;
  }
}

/** A message while the app is closed or in the background (also registered in index.js, before React starts). */
export async function onBackgroundMessage(msg: { data?: Record<string, unknown> }): Promise<void> {
  if (await applyReadSync(msg.data as never)) return;
  const alert = leadAlertOf(msg.data);
  if (alert) await showLeadAlert(alert);
}

export const GENERAL_CHANNEL = 'general';

/** Creates the high-importance default channel used for standard alerts so they show on the lock screen with sound. */
async function ensureGeneralChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await notifee.createChannel({
      id: GENERAL_CHANNEL,
      name: 'تنبيهات عامة · Alerts',
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      sound: 'default',
    });
  } catch {
    /* channel creation is best effort; the OS still delivers with defaults */
  }
}

/** Asks for permission, saves this phone's token on the server, keeps it fresh and opens the screen an alert points to. */
export async function startPush(open: (s: Screen) => void, received: (text: string, screen: Screen | null) => void | Promise<void>, tapped?: (notificationId: string) => void): Promise<() => void> {
  const stops: Array<() => void> = [];
  try {
    await ensureGeneralChannel();
    if (!(await allowed())) {
      setPushStatus('denied');
      return () => undefined;
    }
    const m = getMessaging();
    await pushTokenForgotten();
    await registerToken(await getToken(m));
    stops.push(onTokenRefresh(m, (t) => { registerToken(t).catch(() => undefined); }));
    // A read on the website or another phone: clear this phone's tray and icon number, show nothing.
    // A new lead for its holder comes as data only: the app shows it with Call and "I reached them".
    setBackgroundMessageHandler(m, onBackgroundMessage);
    stops.push(onMessage(m, async (msg) => {
      if (await applyReadSync(msg.data)) return;
      const alert = leadAlertOf(msg.data);
      const text = alert ? [alert.title, alert.body].filter(Boolean).join(': ') : [msg.notification?.title, msg.notification?.body].filter(Boolean).join(': ');
      return received(text, screenFor(msg.data?.url));
    }));
    // A tap marks that alert read; an address this app has no screen for opens the inbox.
    const openTapped = (data: Record<string, unknown> | undefined) => {
      if (typeof data?.url !== 'string') return;
      if (typeof data.nid === 'string') tapped?.(data.nid);
      open(screenFor(data.url) ?? { name: 'Inbox', params: undefined });
    };
    stops.push(onNotificationOpenedApp(m, (msg) => openTapped(msg.data)));
    const first = await getInitialNotification(m);
    openTapped(first?.data);
  } catch {
    // Alerts are optional: a failure here never blocks the app, but the Notifications screen says they are off.
    setPushStatus('unavailable');
  }
  return () => stops.forEach((f) => f());
}

/** On sign-out: this phone stops getting this broker's alerts. */
export async function stopPush() {
  const t = pushToken();
  void forgetPushToken();
  if (t) await api.removeDevice(t).catch(() => undefined);
}
