import React, { useEffect, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { useBusyDisabled } from '../busy';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationSettings, NotificationSettingsInput, NotifyChannel, NotifyFrequency } from '@wehdathub/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { ErrorView, Loading } from '../components/StateViews';
import { NotificationLogBox } from '../components/NotificationLogBox';
import { isSoloWorkspace, useRightsState } from '../rights';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import { retryPushRegistration, usePushStatus } from '../push';
import { PortalAlertsBox } from '../components/PortalAlertsBox';
import { radius, spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';

const REMINDERS = [30, 60, 120] as const;
/** Alerts go to the app and the website only: an old Telegram or WhatsApp choice shows as both (the server reads it the same way). */
function appAndWebOnly(s: NotificationSettings): NotificationSettings {
  const kinds = Object.fromEntries(Object.entries(s.kinds).map(([k, v]) => [k, v.channel === 'whatsapp' || v.channel === 'telegram' ? { ...v, channel: 'both' as NotifyChannel } : v]));
  return { ...s, kinds };
}
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** The same choices as the website's Settings: per alert type on/off, channel and frequency; reminders; quiet hours.
 * Every change saves as it happens (the new value shows at once, and goes back if the save fails). Quiet hours have their own Save. */
export function NotificationsScreen() {
  const { colors, elev } = useTheme();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const queries = useQueryClient();
  const busy = useBusyDisabled();
  const pushStatus = usePushStatus();
  const { rights, workspace } = useRightsState();
  const isSolo = isSoloWorkspace(workspace);
  const q = useQuery({ queryKey: ['notification-settings'], queryFn: () => api.notificationSettings() });
  const [draft, setDraft] = useState<NotificationSettings | null>(null);
  const [quietBusy, setQuietBusy] = useState(false);
  useEffect(() => {
    if (q.data) setDraft(appAndWebOnly(q.data));
  }, [q.data]);

  if (q.isLoading) return <Loading kind="lines" />;
  if (!draft) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;

  const channels: { value: NotifyChannel; label: string }[] = [
    { value: 'both', label: t(lang, 'chBoth') },
    { value: 'app', label: t(lang, 'chApp') },
    { value: 'web', label: t(lang, 'chWeb') },
  ];
  const freqs: { value: NotifyFrequency; label: string }[] = [
    { value: 'immediate', label: t(lang, 'fqImmediate') },
    { value: 'hourly', label: t(lang, 'fqHourly') },
    { value: 'daily', label: t(lang, 'fqDaily') },
  ];

  /** The body for one save: nothing changed except what the caller sets. Quiet hours are sent as the server has them, since the server overwrites them on every save. */
  const base = (): NotificationSettingsInput => ({ kinds: {}, reminderMinutes: draft.reminderMinutes, quiet: q.data?.quiet ?? draft.quiet });
  /** One save. The new value is already on screen; a failure puts `revert`'s value back and says so. */
  const persist = async (body: Partial<NotificationSettingsInput>, revert: () => void) => {
    try {
      await api.saveNotificationSettings({ ...base(), ...body });
    } catch (e) {
      revert();
      toast(errorText(e, lang), true);
    }
  };
  const setKind = (k: string, patch: Partial<NotificationSettings['kinds'][string]>) => {
    const before = draft.kinds[k];
    const next = { ...before, ...patch };
    setDraft({ ...draft, kinds: { ...draft.kinds, [k]: next } });
    // A locked alert is not saved from here; an urgent one keeps its switch and frequency, only its channel is saved.
    if (before.locked) return;
    persist({ kinds: { [k]: before.urgent ? { channel: next.channel } : { on: next.on, channel: next.channel, frequency: next.frequency } } }, () => setDraft((d) => d && { ...d, kinds: { ...d.kinds, [k]: before } }));
  };
  const setAgencyUnitChecks = (enabled: boolean) => {
    const before = draft.agencyUnitChecks;
    setDraft({ ...draft, agencyUnitChecks: { enabled, locked: false } });
    persist({ agencyUnitChecks: enabled }, () => setDraft((d) => d && { ...d, agencyUnitChecks: before }));
  };
  const toggleReminder = (m: number) => {
    const before = draft.reminderMinutes;
    const next = before.includes(m) ? before.filter((x) => x !== m) : [...before, m].sort((a, b) => a - b);
    setDraft({ ...draft, reminderMinutes: next });
    persist({ reminderMinutes: next }, () => setDraft((d) => d && { ...d, reminderMinutes: before }));
  };
  const setQuiet = (patch: Partial<NotificationSettings['quiet']>) => setDraft({ ...draft, quiet: { ...draft.quiet, ...patch } });
  const step = (key: 'start' | 'end', d: number) => setQuiet({ [key]: (draft.quiet[key] + d + 24) % 24 });
  const saveQuiet = async () => {
    setQuietBusy(true);
    try {
      const saved = await api.saveNotificationSettings({ ...base(), quiet: draft.quiet });
      queries.setQueryData(['notification-settings'], saved);
      toast(t(lang, 'notifSaved'));
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setQuietBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.body, { backgroundColor: colors.bg }]}>
      <View testID="delivery-status" style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'deliveryStatusTitle')}</Text>
        <View style={styles.row}><Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'phoneNotifLabel')}</Text><Text testID="phone-push-status" style={{ color: pushStatus === 'denied' || pushStatus === 'unavailable' || pushStatus === 'failed' ? colors.danger : colors.muted }}>{pushStatus === 'on' ? t(lang, 'statusOn') : pushStatus === null ? '—' : t(lang, 'statusOff')}</Text></View>
        {typeof draft.browserPushCount === 'number' ? <View style={styles.row}><Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'browserNotifLabel')}</Text><Text style={{ color: colors.muted }}>{draft.browserPushCount > 0 ? `${t(lang, 'statusOn')} (${draft.browserPushCount})` : t(lang, 'statusOff')}</Text></View> : null}
        <View style={styles.row}><Text style={[styles.flex, { color: colors.muted }]}>{t(lang, 'telegramAccountLabel')}</Text><Text style={{ color: draft.telegramLinked ? colors.muted : colors.warn }}>{t(lang, draft.telegramLinked ? 'statusConnected' : 'statusDisconnected')}</Text></View>
        {pushStatus === 'on' ? <Button testID="push-test" size="sm" variant="secondary" label={lang === 'ar' ? 'ابعت إشعار تجربة' : 'Send a test notification'} onPress={async () => {
          try {
            const r = await api.notificationTest();
            toast(r.ok ? (lang === 'ar' ? 'اتبعت إشعار تجربة لتليفوناتك.' : 'Test notification sent to your phones.')
              : r.reason === 'no_device' ? (lang === 'ar' ? 'التليفون ده لسه مش متسجل. اقفل التطبيق وافتحه تاني.' : 'This phone is not registered yet. Close the app and open it again.')
              : (lang === 'ar' ? 'الإرسال فشل. جرّب تاني بعد شوية.' : 'Sending failed. Try again in a little while.'), !r.ok);
          } catch (e) { toast(errorText(e, lang), true); }
        }} /> : null}
        {pushStatus === 'failed' ? <Button testID="push-retry" size="sm" variant="secondary" label={t(lang, 'retry')} onPress={() => { retryPushRegistration(); }} /> : null}
        {pushStatus === 'denied' ? <Button testID="push-open-settings" size="sm" variant="secondary" label={t(lang, 'openSettings')} onPress={() => { Linking.openSettings().catch(() => undefined); }} /> : null}
      </View>
      {pushStatus === 'denied' || pushStatus === 'unavailable' || pushStatus === 'failed' ? (
        <View testID="push-status" style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={{ color: colors.text }}>{t(lang, pushStatus === 'denied' ? 'pushDenied' : pushStatus === 'failed' ? 'pushFailed' : 'pushUnavailable')}</Text>
        </View>
      ) : null}
      <Text variant="heading" weight="bold" style={[styles.h, { color: colors.text }]}>🔔 {t(lang, 'notifWhere')}</Text>
      <Text style={{ color: colors.muted }}>{t(lang, 'notifHint')}</Text>
      {draft.agencyUnitChecks ? <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <View style={styles.row}>
          <Text variant="body" weight="bold" style={[styles.flex, { color: colors.text }]}>{lang === 'ar' ? 'تذكير الوحدات اللي محتاجة تحديث' : 'Reminders for units needing an update'}</Text>
          <BusySwitch testID="agency-unit-checks" accessibilityLabel={lang === 'ar' ? 'تذكير الوحدات اللي محتاجة تحديث' : 'Reminders for units needing an update'}
            value={draft.agencyUnitChecks.enabled} disabled={draft.agencyUnitChecks.locked}
            onValueChange={setAgencyUnitChecks} />
        </View>
        <Text style={{ color: colors.muted }}>{lang === 'ar' ? 'هيوصلك سؤال عن الوحدات اللي محدش أكدها بقالها 21 يوم.' : 'You get asked about units nobody confirmed for 21 days.'}</Text>
        {draft.agencyUnitChecks.locked ? <Text style={{ color: colors.muted }}>{t(lang, 'notifLockedBy')}</Text> : null}
      </View> : null}
      {rights.agencyOwner ? <PortalAlertsBox /> : null}
      {Object.entries(draft.kinds).map(([k, v]) => {
        const fixed = Boolean(v.locked);
        const off = !v.on;
        return (
          <View key={k} testID={`kind-${k}`} style={[styles.card, elev('md'), { borderColor: colors.border, backgroundColor: colors.card }]}>
            <View style={styles.row}>
              <Text variant="body" weight="bold" style={[styles.flex, { color: colors.text }]}>{v.label[lang]}</Text>
              {v.urgent ? null : <BusySwitch testID={`on-${k}`} value={v.on} disabled={fixed} onValueChange={(on) => setKind(k, { on })} />}
            </View>
            {v.urgent ? <Text style={{ color: colors.muted }}>{t(lang, 'notifAlways')}</Text> : null}
            {fixed ? <Text style={{ color: colors.muted }}>🔒 {t(lang, 'notifLockedBy')}</Text> : null}
            {/* No point choosing a channel for an alert that is switched off. */}
            <Text style={{ color: colors.muted }}>{t(lang, 'notifChannel')}</Text>
            <Chips testID={`channel-${k}`} options={channels} value={v.channel} disabled={off || fixed || busy} onChange={(channel) => setKind(k, { channel })} />
            {v.urgent ? null : (
              <>
                <Text style={{ color: colors.muted }}>{t(lang, 'notifFreq')}</Text>
                <Chips testID={`freq-${k}`} options={freqs} value={v.frequency} disabled={off || fixed || busy} onChange={(frequency) => setKind(k, { frequency })} />
              </>
            )}
          </View>
        );
      })}
      <Text variant="heading" weight="bold" style={[styles.h, { color: colors.text }]}>⏰ {t(lang, 'remindersTitle')}</Text>
      <Text style={{ color: colors.muted }}>{t(lang, 'remindersHint')}</Text>
      <View style={styles.wrap}>
        {REMINDERS.map((m) => {
          const on = draft.reminderMinutes.includes(m);
          return (
            <PressableScale soft key={m} testID={`reminder-${m}`} disabled={busy} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: busy }} onPress={() => toggleReminder(m)} style={[styles.chip, { borderColor: on ? colors.primary : colors.border }, on && { backgroundColor: colors.primary }]}>
              <Text variant="bodySm" weight={on ? 'bold' : 'regular'} style={{ color: on ? colors.onPrimary : colors.text }}>{t(lang, m === 30 ? 'min30' : m === 60 ? 'min60' : 'min120')}</Text>
            </PressableScale>
          );
        })}
      </View>
      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]} testID="quiet-section">
        <Text variant="heading" weight="bold" style={[styles.h, { color: colors.text }]}>🌙 {t(lang, 'quietTitle')}</Text>
        <View style={styles.row}>
          <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'quietHold')}</Text>
          <BusySwitch testID="quiet-switch" value={draft.quiet.enabled} disabled={quietBusy} onValueChange={(enabled) => setQuiet({ enabled })} />
        </View>
        {(['start', 'end'] as const).map((key) => (
          <View key={key} style={styles.row}>
            <Text style={[styles.flex, { color: draft.quiet.enabled ? colors.text : colors.muted }]}>{t(lang, key === 'start' ? 'quietFrom' : 'quietUntil')}</Text>
            <PressableScale soft testID={`${key}-minus`} accessibilityLabel="-" disabled={!draft.quiet.enabled || quietBusy} onPress={() => step(key, -1)} style={[styles.step, { borderColor: colors.border, opacity: draft.quiet.enabled ? 1 : 0.4 }]}><Text variant="heading" weight="regular" style={{ color: colors.text }}>−</Text></PressableScale>
            <Text testID={`${key}-value`} variant="heading" weight="regular" style={[{ color: colors.text }, sx.minWidth64_textAlignCenter]}>{hh(draft.quiet[key])}</Text>
            <PressableScale soft testID={`${key}-plus`} accessibilityLabel="+" disabled={!draft.quiet.enabled || quietBusy} onPress={() => step(key, 1)} style={[styles.step, { borderColor: colors.border, opacity: draft.quiet.enabled ? 1 : 0.4 }]}><Text variant="heading" weight="regular" style={{ color: colors.text }}>+</Text></PressableScale>
          </View>
        ))}
        <Button testID="save-quiet" label={t(lang, 'save')} onPress={saveQuiet} loading={quietBusy} />
      </View>
      {(rights.manager || rights.agencyOwner) && !isSolo ? <NotificationLogBox /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.xl, gap: spacing.md },
  h: { marginTop: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  step: { width: 44, height: 44, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
