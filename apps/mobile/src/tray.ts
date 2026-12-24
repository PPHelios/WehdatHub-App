import notifee from '@notifee/react-native';
import { restoreNextShowing } from './nextShowing';

/** Closes the notifications still shown on the phone and clears the number on the app icon (when nothing is unread). */
export async function clearTray(): Promise<void> {
  try {
    await notifee.cancelAllNotifications();
    await notifee.setBadgeCount(0);
    await restoreNextShowing();
  } catch {
    /* the phone refused or the module is missing: the inbox itself is unaffected */
  }
}

/**
 * Read on one device clears the others: the server sends a quiet message (no alert shown) with the unread count after a
 * read or a delete on the website or another phone. Nothing unread closes the tray; otherwise the icon shows the count.
 * Returns true when the message was a read sync (so it is never shown as an alert).
 */
export async function applyReadSync(data: Record<string, unknown> | undefined): Promise<boolean> {
  if (!data || data.kind !== 'read_sync') return false;
  const unread = Math.max(0, Number(data.unread) || 0);
  if (unread === 0) {
    await clearTray();
    return true;
  }
  try {
    await notifee.setBadgeCount(unread);
  } catch {
    /* the phone refused: the inbox itself is unaffected */
  }
  return true;
}
