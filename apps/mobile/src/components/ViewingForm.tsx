import React, { useRef, useState } from 'react';
import { PressableScale } from './PressableScale';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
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
import { SegmentedControl } from './Charts';
import { DayPicker } from './DayPicker';
import { Field } from './Field';
import { toastError } from './Toast';
import { sx } from '../sharedStyles';

const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
/** How far ahead a day can be picked. */
const MAX_DAYS = 365;
/** A booking has only a start time: a showing is taken to block one hour. A call blocks nothing. */
const SHOWING_MS = 3600_000;

export type ScheduleKind = 'call' | 'viewing';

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

/** Day offset from today and hour (9-23) of a planned time, to prefill the form. */
export function prefillSlot(at: string | undefined, now = new Date()): { day: number; hour: number } | null {
  const d = at ? new Date(at) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  // Cairo day and hour, the same clock viewingInstant writes.
  const cairoDay = (ms: number) => { const w = new Date(cairoWallMs(ms)); return Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()); };
  const day = Math.round((cairoDay(d.getTime()) - cairoDay(now.getTime())) / 86400000);
  return { day: Math.min(MAX_DAYS, Math.max(0, day)), hour: Math.min(23, Math.max(9, new Date(cairoWallMs(d.getTime())).getUTCHours())) };
}

/**
 * Pick a day and a time slot. The signed-in person's booked times are coloured, and picking one says who it is with. With `onCall` a switch chooses
 * between a call follow-up and a showing; without it this books a showing only. A taken slot warns and still allows it.
 */
export function ViewingForm({ lead, unitCode = '', initialAt, initialKind = 'viewing', canShow = true, onCall, onShowing, onClose }: {
  lead: ApiLead; unitCode?: string; initialAt?: string; initialKind?: ScheduleKind; canShow?: boolean;
  onCall?: (at: Date) => Promise<boolean> | boolean; onClose?: () => void;
  /** Only picks the time: the caller saves it later (no unit or place here). */
  onShowing?: (at: Date) => void;
}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const slot = prefillSlot(initialAt);
  const [picked, setPicked] = useState<ScheduleKind>(initialKind);
  const kind: ScheduleKind = !onCall ? 'viewing' : canShow ? picked : 'call';
  const [day, setDay] = useState(slot?.day ?? 1);
  const [hour, setHour] = useState(slot?.hour ?? 11);
  const [place, setPlace] = useState('');
  const [unit, setUnit] = useState(unitCode);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ViewingSet | null>(null);
  const [showMessage, setShowMessage] = useState(false);
  // One save key per booking: a retry after a lost answer gets a fresh client link instead of a conflict.
  const saveKey = useRef(newRequestId());

  const booked = useQuery({
    queryKey: ['slots', day], retry: false,
    queryFn: () => api.slots(viewingInstant(day, 0), viewingInstant(day + 1, 0)),
  }).data?.items ?? [];
  const wallNow = new Date(cairoWallMs(Date.now()));
  const today = Date.UTC(wallNow.getUTCFullYear(), wallNow.getUTCMonth(), wallNow.getUTCDate());
  /** What is already in this hour, leaving out this client's own booking (saving moves it). */
  const inSlot = (h: number) => {
    const start = Date.parse(viewingInstant(day, h));
    return booked.filter((b) => {
      const at = Date.parse(b.at);
      if (b.leadRef === lead.ref) return false;
      return b.kind === 'showing' ? Math.abs(at - start) < SHOWING_MS : at >= start && at < start + SHOWING_MS;
    });
  };
  const chosen = inSlot(hour);
  const clash = chosen.filter((b) => b.kind === 'showing');
  const who = (b: (typeof booked)[number]) => `${t(lang, b.kind === 'showing' ? 'fuViewing' : 'fuCall')} · ${b.leadName || b.leadRef}`;
  const save = async () => {
    setError(null);
    if (kind === 'call') {
      if (await onCall!(new Date(viewingInstant(day, hour)))) {
        void qc.invalidateQueries({ queryKey: ['slots'] });
        onClose?.();
      }
      return;
    }
    if (onShowing) {
      onShowing(new Date(viewingInstant(day, hour)));
      onClose?.();
      return;
    }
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
    void Promise.all([qc.invalidateQueries({ queryKey: ['lead', lead.ref] }), qc.invalidateQueries({ queryKey: ['leads'] }), qc.invalidateQueries({ queryKey: ['today'] }), qc.invalidateQueries({ queryKey: ['viewings'] }), qc.invalidateQueries({ queryKey: ['slots'] })]).catch(() => undefined);
  };

  return (
    <View style={styles.box}>
      {onCall && canShow ? (
        <SegmentedControl testID="schedule-kind" value={kind} onChange={setPicked} options={[
          { value: 'call', label: t(lang, 'fuCall') },
          { value: 'viewing', label: t(lang, 'fuViewing') },
        ]} />
      ) : null}
      <Text style={{ color: colors.muted }}>{t(lang, 'viewingDay')}</Text>
      <DayPicker today={today} value={day} onChange={setDay} lang={lang} />
      <Text style={{ color: colors.muted }}>{t(lang, 'viewingTime')}</Text>
      <View testID="fu-hour" style={styles.hours}>
        {HOURS.map((h) => {
          const here = inSlot(h);
          const showing = here.some((b) => b.kind === 'showing');
          const on = h === hour;
          return (
            <PressableScale soft key={h} testID={`hour-${h}`} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityLabel={[`${h}:00`, ...here.map(who)].join(', ')} onPress={() => setHour(h)}
              style={[styles.hour, { borderColor: showing ? colors.danger : here.length ? colors.primaryInk : colors.border, backgroundColor: showing ? colors.badSoft : here.length ? colors.primarySoft : colors.card }, on && styles.hourOn, on && { borderColor: colors.text }]}>
              <Text style={{ color: showing ? colors.danger : colors.text }}>{`${h}:00`}</Text>
            </PressableScale>
          );
        })}
      </View>
      {chosen.length ? (
        <View testID={clash.length ? 'slot-taken' : 'slot-details'}>
          {clash.length ? <Text style={{ color: colors.danger }}>{t(lang, 'slotTaken')} {clash.map((b) => b.leadName || b.leadRef).join('، ')}</Text> : null}
          {chosen.filter((b) => b.kind === 'call').map((b) => <Text key={`${b.leadRef}${b.at}`} style={{ color: colors.muted }}>{who(b)}</Text>)}
        </View>
      ) : null}
      {kind === 'viewing' && !onShowing ? <>
        <Field testID="viewing-unit" label={t(lang, 'viewingUnit')} value={unit} onChangeText={setUnit} autoCapitalize="characters" autoCorrect={false} />
        <Field testID="viewing-place" label={t(lang, 'viewingPlace')} value={place} onChangeText={setPlace} />
      </> : null}
      {error ? <Text testID="viewing-error" style={{ color: colors.danger }}>{error}</Text> : null}
      <Button testID={kind === 'call' ? 'fu-save' : 'viewing-save'} label={t(lang, clash.length ? 'bookAnyway' : kind === 'call' || onShowing ? 'save' : 'saveViewing')} onPress={save} />
      {onClose ? <Button testID="fu-cancel" variant="secondary" label={t(lang, 'cancel')} onPress={onClose} /> : null}
      {done ? (
        <View testID="viewing-done" style={[styles.result, { borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text style={[styles.flex, { color: colors.accentText }]}>{t(lang, 'viewingSaved')}</Text>
            <PressableScale soft testID="viewing-info" accessibilityRole="button" accessibilityLabel={t(lang, 'clientMessage')} hitSlop={12} onPress={() => setShowMessage((s) => !s)}>
              <Text style={[{ color: colors.primaryInk, fontSize: typeScale.heading.fontSize }, sx.fontWeight800]}>ⓘ</Text>
            </PressableScale>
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
  hours: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hour: { width: '22%', minHeight: 44, borderWidth: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  hourOn: { borderWidth: 3 },
});
