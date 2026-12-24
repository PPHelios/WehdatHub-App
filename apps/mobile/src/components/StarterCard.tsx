import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiChecklist, ApiChecklistStep } from '@wehdathub/shared';
import { track } from '../analytics';
import { api } from '../api';
import { useAuth } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { enter, exit, layout } from '../motion';
import type { RootStackParams } from '../navigation';
import { meOptions } from '../queries';
import { openAssistant } from '../searchLink';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { SectionCard } from './SectionCard';
import { toast } from './Toast';

type Nav = NativeStackNavigationProp<RootStackParams>;

/** The server's step targets on the app's screens. A step with a target that is not here is left out. */
const OPEN: Record<string, (nav: Nav) => void> = {
  unit_new: (nav) => nav.navigate('AddUnit'),
  units: (nav) => nav.navigate('UnitsList'),
  units_no_photos: (nav) => nav.navigate('UnitsList', { missingPhotos: true }),
  units_missing: (nav) => nav.navigate('UnitsConfirm', { initialTab: 'details' }),
  lead_new: (nav) => nav.navigate('NewLead'),
  leads: (nav) => nav.navigate('LeadsList'),
  leads_unassigned: (nav) => nav.navigate('LeadsList', { queue: 'unassigned' }),
  leads_late: (nav) => nav.navigate('LeadsList', { tab: 'overdue_calls' }),
  team: (nav) => nav.navigate('Team'),
  team_invite: (nav) => nav.navigate('Invite'),
  search: (nav) => openAssistant(nav),
  telegram: (nav) => nav.navigate('ConnectTelegram'),
};

/** The first steps on Home: the server's list for this person (their role, ticked from their own work), until it is finished or hidden. */
export function StarterCard() {
  const { colors } = useTheme();
  const nav = useNavigation<Nav>();
  const qc = useQueryClient();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const list = useQuery(meOptions()).data?.checklist;

  // Back on Home after doing a step elsewhere: ask again, only while the list is open.
  const isOpen = Boolean(list?.open);
  const focused = useIsFocused();
  const wasAway = useRef(false);
  useEffect(() => {
    if (!focused) { wasAway.current = true; return; }
    if (isOpen && wasAway.current) qc.invalidateQueries({ queryKey: ['me'] });
    wasAway.current = false;
  }, [focused, isOpen, qc]);

  // Finished while this screen was in use: said once. The server closes the list by itself.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (list?.open) wasOpen.current = true;
    else if (list?.finished && wasOpen.current) { wasOpen.current = false; toast(t(lang, 'starterAllDone')); }
  }, [lang, list]);

  const doneBefore = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!list?.steps) return;
    const now = new Set(list.steps.filter((s) => s.done).map((s) => s.id));
    // The first answer only records what was already done; later ticks are steps finished now.
    if (doneBefore.current) now.forEach((id) => { if (!doneBefore.current!.has(id)) track('starter_step_done', { step: id }); });
    doneBefore.current = now;
  }, [list]);

  if (!list?.open || !list.steps) return null;
  const steps = list.steps.filter((s) => OPEN[s.target]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['me'] });
  const open = (s: ApiChecklistStep) => {
    if (s.seen && !s.done) api.checklist('seen', s.id).then(refresh).catch(() => undefined);
    OPEN[s.target](nav);
  };
  const hide = () => {
    qc.setQueryData<{ checklist?: ApiChecklist }>(['me'], (me) => (me ? { ...me, checklist: { open: false } } : me));
    api.checklist('close').catch((e) => { toast(errorText(e, lang), true); refresh(); });
  };

  const count = t(lang, 'starterCount').replace('{done}', String(list.done)).replace('{total}', String(list.total));
  return (
    <Animated.View entering={enter()} exiting={exit} layout={layout}>
      <SectionCard testID="starter-card" title={t(lang, 'starterTitle')} subtitle={list.finished ? t(lang, 'starterAllDone') : t(lang, 'starterBack')}
        action={<Button testID="starter-dismiss" size="sm" variant="quiet" label={t(lang, 'starterDismiss')} onPress={hide} />}>
        <View style={styles.progress} accessible accessibilityLabel={count}>
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View style={[styles.fill, { backgroundColor: colors.primary, width: `${Math.round(((list.done ?? 0) / Math.max(1, list.total ?? 1)) * 100)}%` }]} />
          </View>
          <Text variant="caption" weight="bold" style={{ color: colors.text }}>{count}</Text>
        </View>
        {steps.map((s, i) => {
          const next = s.id === list.next;
          return (
            <PressableScale soft key={s.id} testID={`starter-step-${s.id}`} accessibilityRole="button" accessibilityState={{ checked: s.done }} onPress={() => open(s)}
              style={[styles.row, next && { backgroundColor: colors.primarySoft }]}>
              <View style={[styles.mark, { borderColor: next ? colors.primary : colors.border }, s.done && { borderColor: colors.okSoft, backgroundColor: colors.okSoft }]}>
                {s.done ? <Icon name="check" size={16} color={colors.okInk} /> : <Text variant="caption" weight="bold" style={{ color: next ? colors.primaryInk : colors.muted }}>{i + 1}</Text>}
              </View>
              <View style={styles.copy}>
                <Text variant="body" weight={s.done ? 'regular' : 'bold'} style={{ color: s.done ? colors.muted : colors.text }}>{s.optional ? `${s.label} ${t(lang, 'starterOptional')}` : s.label}</Text>
                {next ? <Text variant="bodySm" style={{ color: colors.muted }}>{s.why}</Text> : null}
              </View>
            </PressableScale>
          );
        })}
      </SectionCard>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
});
