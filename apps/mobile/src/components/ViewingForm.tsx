import React, { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useQueryClient } from '@tanstack/react-query';
import { AR_LOCALE, ApiClientError } from '@wehdathub/shared';
import type { ApiLead, ViewingSet } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { tick } from '../haptics';
import { t } from '../i18n';
import { leadLang } from '../prefs';
import { newRequestId } from '../leadCommand';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';
import { toastError } from './Toast';
import { sx } from '../sharedStyles';

const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

const CAIRO = 'Africa/Cairo';

/** Wall-clock time in Cairo, read as if it were UTC (so day arithmetic does not depend on the phone's timezone). */
function cairoWallMs(ms: number): number {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[part.type] = part.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
}

/** Date and time as the server wants them: a Cairo day and hour (the business timezone), as an ISO instant. */
export function viewingInstant(dayOffset: number, hour: number, now = new Date()): string {
  const day = new Date(cairoWallMs(now.getTime()));
  day.setUTCDate(day.getUTCDate() + dayOffset);
  const wall = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour);
  // Cairo's offset changes with daylight saving, so look it up at the instant itself and correct once.
  let instant = wall - (cairoWallMs(wall) - wall);
  instant = wall - (cairoWallMs(instant) - instant);
  return new Date(instant).toISOString();
}

/** Schedules a viewing and shows its confirmation text on request. */
/** Day offset (0-7) and hour (9-20) of a planned time, to prefill the form. */
export function prefillSlot(at: string | undefined, now = new Date()): { day: number; hour: number } | null {
  const d = at ? new Date(at) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  // Cairo day and hour, the same clock viewingInstant writes.
  const cairoDay = (ms: number) => { const w = new Date(cairoWallMs(ms)); return Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()); };
  const day = Math.round((cairoDay(d.getTime()) - cairoDay(now.getTime())) / 86400000);
  return { day: Math.min(7, Math.max(0, day)), hour: Math.min(20, Math.max(9, new Date(cairoWallMs(d.getTime())).getUTCHours())) };
}

export function ViewingForm({ lead, unitCode = '', initialAt }: { lead: ApiLead; unitCode?: string; initialAt?: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const slot = prefillSlot(initialAt);
  const [day, setDay] = useState(slot?.day ?? 1);
  const [hour, setHour] = useState(slot?.hour ?? 11);
  const [place, setPlace] = useState('');
  const [unit, setUnit] = useState(unitCode);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ViewingSet | null>(null);
  const [showMessage, setShowMessage] = useState(false);
  // One save key per booking: a retry after a lost answer gets a fresh client link instead of a conflict.
  const saveKey = useRef(newRequestId());

  const days = Array.from({ length: 8 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return { value: String(i), label: i === 0 ? t(lang, 'today') : d.toLocaleDateString(lang === 'ar' ? AR_LOCALE : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) };
  });
  const save = async () => {
    setError(null);
    try {
      const cur = (qc.getQueryData(['lead', lead.ref]) as { lead: ApiLead } | undefined)?.lead ?? lead;
      const r = await api.setViewing(lead.ref, { version: cur.version, at: viewingInstant(day, hour), unitCode: unit.trim() || undefined, place: place.trim() || undefined, lang: leadLang(cur), requestId: saveKey.current });
      saveKey.current = newRequestId();
      tick();
      setDone(r);
    } catch (e) {
      setError(toastError(e instanceof ApiClientError && e.code === 'past' ? t(lang, 'pastTime') : e instanceof ApiClientError && e.status === 409 ? t(lang, 'leadChanged') : errorText(e, lang)));
      return;
    }
    // The viewing is saved at this point: a refresh failure must not show it as failed (a retry would book a second one).
    void Promise.all([qc.invalidateQueries({ queryKey: ['lead', lead.ref] }), qc.invalidateQueries({ queryKey: ['leads'] }), qc.invalidateQueries({ queryKey: ['today'] }), qc.invalidateQueries({ queryKey: ['viewings'] })]).catch(() => undefined);
  };

  return (
    <View style={styles.box}>
      <Text style={{ color: colors.muted }}>{t(lang, 'viewingDay')}</Text>
      <Chips options={days} value={String(day)} onChange={(v) => setDay(Number(v))} />
      <Text style={{ color: colors.muted }}>{t(lang, 'viewingTime')}</Text>
      <Chips options={HOURS.map((h) => ({ value: String(h), label: `${h}:00` }))} value={String(hour)} onChange={(v) => setHour(Number(v))} />
      <Field testID="viewing-unit" label={t(lang, 'viewingUnit')} value={unit} onChangeText={setUnit} autoCapitalize="characters" autoCorrect={false} />
      <Field testID="viewing-place" label={t(lang, 'viewingPlace')} value={place} onChangeText={setPlace} />
      {error ? <Text testID="viewing-error" style={{ color: colors.danger }}>{error}</Text> : null}
      <Button testID="viewing-save" label={t(lang, 'saveViewing')} onPress={save} />
      {done ? (
        <View testID="viewing-done" style={[styles.result, { borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text style={[styles.flex, { color: colors.accentText }]}>{t(lang, 'viewingSaved')}</Text>
            <Pressable testID="viewing-info" accessibilityRole="button" accessibilityLabel={t(lang, 'clientMessage')} hitSlop={12} onPress={() => setShowMessage((s) => !s)}>
              <Text style={[{ color: colors.primaryInk, fontSize: typeScale.heading.fontSize }, sx.fontWeight800]}>ⓘ</Text>
            </Pressable>
          </View>
          {showMessage ? <Text testID="viewing-message" style={{ color: colors.text }}>{done.message}</Text> : null}
          {done.wa ? <Button testID="viewing-send" variant="secondary" label={t(lang, 'sendToClient')} onPress={() => { Linking.openURL(done.wa!).catch(() => undefined); }} /> : null}
          <Button testID="viewing-finish" variant="quiet" label={t(lang, 'vf_done')} onPress={() => setDone(null)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  result: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
