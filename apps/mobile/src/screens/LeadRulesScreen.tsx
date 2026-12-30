import React, { useEffect, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';
import { toastError } from '../components/Toast';
import { sx } from '../sharedStyles';

const fmtHour = (h: string, lang: 'ar' | 'en') => {
  const n = Number(h);
  if (!Number.isFinite(n) || n < 0 || n > 24) return '';
  const hh = n % 12 || 12;
  const pm = n >= 12 && n < 24;
  return lang === 'ar' ? `${hh} ${pm ? 'م' : 'ص'}` : `${hh} ${pm ? 'PM' : 'AM'}`;
};
const day = (plus: number) => new Date(Date.now() + plus * 86400000).toISOString().slice(0, 10);

/** Managers: the "no reply, move the lead" rule, round robin for new leads, and who is away. */
export function LeadRulesScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const q = useQuery({ queryKey: ['team-rules'], queryFn: () => api.teamRules() });
  const [on, setOn] = useState(false);
  const [wait, setWait] = useState('30');
  const [start, setStart] = useState('9');
  const [end, setEnd] = useState('21');
  const [rr, setRr] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!q.data) return;
    setOn(q.data.rules.enabled);
    setWait(String(q.data.rules.wait_minutes));
    setStart(String(q.data.rules.start));
    setEnd(String(q.data.rules.end));
    setRr(q.data.roundRobin);
  }, [q.data]);

  if (q.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const d = q.data;

  // Small teams share leads and set away dates; the response rule belongs to the agency plan.
  const canRules = d.canRules !== false;

  const save = async () => {
    setMsg(null);
    try {
      if (canRules) await api.saveTeamRules({ enabled: on, wait_minutes: wait, start, end, days: d.rules.days, max_jumps: d.rules.max_jumps });
      await api.saveTeamRouting({ roundRobin: rr, order: d.order });
      await qc.invalidateQueries({ queryKey: ['team-rules'] });
      setMsg(t(lang, 'rulesSaved'));
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
    }
  };
  const away = async (id: string, until: string | null) => {
    try {
      await api.setTeamAway(id, until);
      await Promise.all([qc.invalidateQueries({ queryKey: ['team-rules'] }), qc.invalidateQueries({ queryKey: ['team'] })]);
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <Text variant="heading" weight="bold" style={[styles.h, { color: colors.text }]}>{t(lang, 'rrTitle')}</Text>
      <View style={styles.row}><Text style={[{ color: colors.text }, sx.flex1]}>{t(lang, 'rrOn')}</Text><BusySwitch testID="rr-switch" value={rr} onValueChange={setRr} /></View>
      <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'rrLoad')}</Text>
      {canRules ? (
        <>
          <Text variant="heading" weight="bold" style={[styles.h, { color: colors.text }]}>{t(lang, 'ruleTitle')}</Text>
          <View style={styles.row}><Text style={[{ color: colors.text }, sx.flex1]}>{t(lang, 'ruleOn')}</Text><BusySwitch testID="rule-switch" value={on} onValueChange={setOn} /></View>
          <Field label={t(lang, 'ruleWait')} value={wait} onChangeText={setWait} keyboardType="number-pad" testID="rule-wait" />
          <View style={styles.row}>
            <View style={styles.flex}><Field label={t(lang, 'ruleFrom')} value={start} onChangeText={setStart} keyboardType="number-pad" hint={fmtHour(start, lang)} /></View>
            <View style={styles.flex}><Field label={t(lang, 'ruleTo')} value={end} onChangeText={setEnd} keyboardType="number-pad" hint={fmtHour(end, lang)} /></View>
          </View>
        </>
      ) : null}
      {msg ? <Text testID="rules-message" style={{ color: colors.accentInk }}>{msg}</Text> : null}
      <Button testID="rules-save" label={t(lang, 'save')} onPress={save} />
      <Text variant="heading" weight="bold" style={[styles.h, { color: colors.text }]}>{t(lang, 'awayTitle')}</Text>
      {d.brokers.length ? null : <EmptyView title={t(lang, 'noTeam')} icon="team" actionLabel={t(lang, 'invite')} onAction={() => nav.navigate('Invite')} />}
      {d.brokers.map((b) => (
        <View key={b.id} style={[styles.card, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[{ color: colors.text }, sx.fontWeight700_flex1]}>{b.name} · {b.open}</Text>
          {b.away ? (
            <PressableScale soft testID={`back-${b.id}`} accessibilityRole="button" onPress={() => away(b.id, null)}><Text style={[{ color: colors.primaryInk }, sx.fontWeight700]}>{t(lang, 'awayBack')}</Text></PressableScale>
          ) : (
            <PressableScale soft testID={`away-${b.id}`} accessibilityRole="button" onPress={() => away(b.id, day(8))}><Text style={[{ color: colors.primaryInk }, sx.fontWeight700]}>{t(lang, 'awayWeek')}</Text></PressableScale>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  h: { marginTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.card, borderWidth: 1 },
});
