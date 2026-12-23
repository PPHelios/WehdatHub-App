import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { BusySwitch } from '../components/BusySwitch';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotifyChannel, NotifyFrequency, TeamPolicyKind } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';

const ON = { '': 'teamPolicyChoose', on: 'teamPolicyOn', off: 'teamPolicyOff' } as const;

/** Owner and managers: for each alert on/off, channel, how often, and whether it is forced for everyone (same rules as the website Team page). */
export function TeamPolicyScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['team-policy'], queryFn: () => api.teamNotificationPolicy() });
  const [rows, setRows] = useState<TeamPolicyKind[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (q.data) setRows(q.data.kinds); }, [q.data]);
  if (q.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => { q.refetch(); }} />;
  const set = (kind: string, patch: Partial<TeamPolicyKind>) => setRows((r) => r.map((x) => (x.kind === kind ? { ...x, ...patch } : x)));
  const channels: { value: NotifyChannel | ''; label: string }[] = [{ value: '', label: t(lang, 'teamPolicyChoose') }, { value: 'both', label: t(lang, 'chBoth') }, { value: 'app', label: t(lang, 'chApp') }, { value: 'web', label: t(lang, 'chWeb') }];
  const freqs: { value: NotifyFrequency | ''; label: string }[] = [{ value: '', label: t(lang, 'teamPolicyChoose') }, { value: 'immediate', label: t(lang, 'fqImmediate') }, { value: 'hourly', label: t(lang, 'fqHourly') }, { value: 'daily', label: t(lang, 'fqDaily') }];
  const save = async () => {
    setSaving(true);
    try {
      // Only rows this person may change are sent; a row with nothing chosen and no lock clears the entry.
      const body = Object.fromEntries(rows.filter((r) => r.mayChange).map((r) => [r.kind, r.on === null && !r.channel && !r.frequency && !r.lock ? null : { on: r.on ?? undefined, channel: r.channel ?? undefined, frequency: r.frequency ?? undefined, lock: Boolean(r.lock) }]));
      const saved = await api.saveTeamNotificationPolicy(body);
      qc.setQueryData(['team-policy'], saved);
      toast(t(lang, 'teamPolicySaved'));
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body}>
      <Text style={{ color: colors.muted }}>{t(lang, 'teamPolicyHint')}</Text>
      {rows.map((r) => {
        const fixed = !r.mayChange;
        return (
          <View key={r.kind} testID={`policy-${r.kind}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text variant="body" weight="bold" style={{ color: colors.text }}>{r.label[lang]}</Text>
            {fixed ? <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'teamPolicyOwnerLocked')}</Text> : null}
            {r.urgent ? <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'teamPolicyUrgent')}</Text> : (
              <>
                <Chips<keyof typeof ON> testID={`policy-on-${r.kind}`} disabled={fixed} soft value={r.on === null ? '' : r.on ? 'on' : 'off'} onChange={(v) => set(r.kind, { on: v === '' ? null : v === 'on' })}
                  options={(Object.keys(ON) as (keyof typeof ON)[]).map((k) => ({ value: k, label: t(lang, ON[k]) }))} />
                <Chips<NotifyFrequency | ''> testID={`policy-freq-${r.kind}`} disabled={fixed || r.on === false} soft value={r.frequency ?? ''} onChange={(v) => set(r.kind, { frequency: v || null })} options={freqs} />
              </>
            )}
            <Chips<NotifyChannel | ''> testID={`policy-ch-${r.kind}`} disabled={fixed || r.on === false} soft value={r.channel ?? ''} onChange={(v) => set(r.kind, { channel: v || null })} options={channels} />
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'teamPolicyForce')}</Text>
              <BusySwitch testID={`policy-lock-${r.kind}`} disabled={fixed} value={Boolean(r.lock)} onValueChange={(v) => set(r.kind, { lock: v ? 'manager' : null })} />
            </View>
          </View>
        );
      })}
      <Button testID="policy-save" label={t(lang, 'save')} loading={saving} onPress={save} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.lg, gap: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
