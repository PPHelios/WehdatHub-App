import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { TodayTask } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { bannerText, preEndStatus, unitWarnPct, usePlanState } from '../planState';
import { planT, preEndText, unitCapText } from '../planText';
import { Button } from './Button';
import { TodayCards } from './TodayCards';
import { HomeRow } from './HomeRow';
import type { IconName } from './Icon';
import { rowDate } from '../dates';
import { EmptyView, ErrorView, Loading } from './StateViews';
import { errorText } from '../errors';
import { t, type StringKey } from '../i18n';
import type { RootStackParams } from '../navigation';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { sx } from '../sharedStyles';
import { Pill } from './Pill';
import { UrgencyBadge } from './SectionCard';

const KIND_LABEL: Record<TodayTask['kind'], StringKey> = { late: 'late', viewing: 'viewing', hot: 'hot', call: 'callTask', matches: 'matches' };
const KIND_ICON: Record<TodayTask['kind'], IconName> = { late: 'bell', viewing: 'calendar', hot: 'pulse', call: 'phone', matches: 'units' };

export function TodayCall({ phone, label }: { phone: string; label: string }) {
  return <Button label={label} variant="secondary" size="sm" onPress={() => Linking.openURL(`tel:+${phone}`)} />;
}

export function TodayDetails({ brief, suppressLoading = false }: { brief?: { ops: boolean; units: boolean; viewing: TodayTask | null; approvals?: boolean; approvalsAccess?: boolean; approvalsNames?: boolean; commissions?: boolean; leases?: boolean }; suppressLoading?: boolean } = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const stack = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const q = useQuery({ queryKey: ['today'], queryFn: () => api.today() });
  const planState = usePlanState();

  if (q.isPending) return suppressLoading ? null : <Loading label={t(lang, 'loading')} />;
  if (q.isError || !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} altLabel={t(lang, 'openUnits')} onAlt={() => stack.navigate('UnitsList')} />;
  const { counts, tasks, moreTasks, coldCallCallbacks, coldCallDue, coldCallCampaigns } = q.data;
  const callbacks = coldCallCallbacks ?? [];
  const label = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const viewing = brief?.viewing;
  const remaining = viewing ? tasks.filter((task) => !(
    task.kind === 'viewing' && task.ref === viewing.ref && task.at === viewing.at
    && (!task.phone || task.phone === viewing.phone) && (!task.unitCode || task.unitCode === viewing.unitCode)
  )) : tasks;
  const rawApprovals = q.data.cards?.approvals;
  const approvals = !rawApprovals || brief?.approvals ? null : (() => {
    const access = brief?.approvalsAccess ? 0 : rawApprovals.access;
    const names = brief?.approvalsNames ? 0 : rawApprovals.names;
    return access || names ? { access, names } : null;
  })();
  const cards = q.data.cards && {
    ...q.data.cards,
    ops: brief?.ops ? null : q.data.cards.ops,
    oldUnits: brief?.units ? null : q.data.cards.oldUnits,
    approvals,
    commissions: brief?.commissions ? null : q.data.cards.commissions,
  };
  const leases = brief?.leases ? [] : (q.data.leases ?? []);
  const stats: [StringKey, number, string][] = [['followUps', counts.followUpsToday, colors.primary], ['viewings', counts.viewings, colors.accent], ['newLeads', counts.newLeads, colors.ok]];
  const used = stats.filter(([, n]) => n > 0);

  const preEnd = planState.phase === 'none' ? preEndStatus(planState.allowance) : null;
  const unitPct = unitWarnPct(planState.allowance?.units);

  return (
    <View testID="today-details" style={styles.content}>
      {planState.phase !== 'none' ? (
        <View testID="today-plan-expired" style={[styles.cardAlert, { backgroundColor: colors.card, borderColor: colors.border, borderStartColor: planState.phase === 'grace' ? colors.warn : colors.danger }]}>
          <View style={styles.taskInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{planState.phase === 'grace' ? (lang === 'ar' ? '⏳ فترة سماح' : '⏳ Grace period') : planState.phase === 'readonly' ? (lang === 'ar' ? '🔒 الحساب للقراءة فقط' : '🔒 Read-only') : (lang === 'ar' ? '🛑 الحساب متوقف' : '🛑 Account stopped')}</Text>
            <Text style={{ color: colors.text }}>{bannerText(lang, planState.phase, planState.daysLeft, planState.manager)}</Text>
          </View>
          {planState.manager ? <Button testID="today-plan-renew" label={planT(lang, 'renewCta')} variant="secondary" onPress={() => stack.navigate('Plan')} /> : null}
        </View>
      ) : null}

      {preEnd ? (
        <View testID="today-plan-pre-end" style={[styles.cardAlert, { backgroundColor: colors.card, borderColor: colors.border, borderStartColor: colors.warn }]}>
          <View style={styles.taskInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{lang === 'ar' ? '⏳ تنبيه الباقة' : '⏳ Plan alert'}</Text>
            <Text style={{ color: colors.text }}>{preEndText(lang, preEnd.source, preEnd.daysLeft)}</Text>
            {!planState.manager ? <Text style={{ color: colors.muted }}>{planT(lang, 'askManager')}</Text> : null}
          </View>
          {planState.manager ? (
            <Button
              testID="today-pre-end-renew"
              label={preEnd.source === 'trial' ? (lang === 'ar' ? 'اختار باقة' : 'Choose plan') : planT(lang, 'renewCta')}
              variant="secondary"
              onPress={() => stack.navigate('Plan')}
            />
          ) : null}
        </View>
      ) : null}

      {unitPct !== null ? (
        <View testID="today-unit-cap-warn" style={[styles.cardAlert, { backgroundColor: colors.card, borderColor: colors.border, borderStartColor: unitPct >= 100 ? colors.danger : colors.warn }]}>
          <View style={styles.taskInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{unitPct >= 100 ? (lang === 'ar' ? '🚨 حد الوحدات مكتمل' : '🚨 Unit limit reached') : (lang === 'ar' ? '⚠️ تنبيه حد الوحدات' : '⚠️ Unit limit warning')}</Text>
            <Text style={{ color: colors.text }}>{unitCapText(lang, unitPct)}</Text>
          </View>
          {planState.manager ? (
            <Button
              testID="today-unit-cap-upgrade"
              label={lang === 'ar' ? 'رقّي الباقة' : 'Upgrade plan'}
              variant="secondary"
              onPress={() => stack.navigate('Plan')}
            />
          ) : null}
        </View>
      ) : null}

      {!brief && used.length ? <View style={styles.stats}>
        {used.map(([k, n, tone]) => (
          <View key={k} style={[styles.stat, [{ backgroundColor: colors.card, borderColor: colors.border, borderTopColor: tone }, sx.borderTopWidth3]]}>
            <Text style={[styles.statN, { color: tone }]}>{n}</Text>
            <Text style={{ color: colors.muted }}>{t(lang, k)}</Text>
          </View>
        ))}
      </View> : null}
      {!brief && !remaining.length && !callbacks.length && !coldCallDue?.due && !coldCallCampaigns?.length ? (
        <View style={styles.empty}><EmptyView icon="check" title={t(lang, 'allClear')} hint={t(lang, 'allClearHint')} actionLabel={t(lang, 'openUnits')} actionVariant="primary" onAction={() => stack.navigate('UnitsList')} /></View>
      ) : (
        remaining.length ? <View style={styles.list}>
          {brief ? <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{lang === 'ar' ? 'مهام النهارده' : 'Today’s tasks'}</Text> : null}
          {remaining.map((task) => (
            <HomeRow key={task.ref} testID="today-task" icon={KIND_ICON[task.kind]} title={task.name || task.ref}
              detail={[t(lang, KIND_LABEL[task.kind]), task.matches, task.unitCode].filter(Boolean).join(' · ')}
              onPress={() => stack.navigate('Lead', { ref: task.ref })}>
              {task.phone ? <TodayCall phone={task.phone} label={t(lang, 'call')} /> : null}
            </HomeRow>
          ))}
        </View> : null
      )}
      {coldCallDue?.due ? (
        <View style={styles.list}>
          <HomeRow testID="today-cold-due" icon="phone" title={label('مكالمات مستحقة دلوقتي', 'Calls due now')}
            onPress={() => stack.navigate('ColdCallSheet', { id: 'all-due', title: lang === 'ar' ? 'مكالماتي المستحقة' : 'My due cold calls' })}>
            <Pill label={String(coldCallDue.due)} tone="accent" />
          </HomeRow>
        </View>
      ) : null}
      {coldCallCampaigns?.length ? (
        <View testID="today-campaigns" style={styles.list}>
          <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{label('الحملات', 'Campaigns')}</Text>
          {coldCallCampaigns.map((c) => (
            <HomeRow key={c.runId} testID={`today-campaign-${c.runId}`} icon="phone" title={c.campaign} detail={c.sheet}
              onPress={() => stack.navigate('ColdCallSheet', { id: c.sheetId, title: c.sheet })}>
              <Text style={{ color: colors.text }}>{`${c.attempted}${c.eligible != null ? ' / ' + c.eligible : ''} ${label('اتكلموا', 'called')} · ${c.newLeads} ${label('ليد', 'leads')} · ${c.ownersAdded} ${label('مالك', 'owners')} · ${c.unitsCreated} ${label('وحدة', 'units')}`}</Text>
              {c.overdue > 0 ? <UrgencyBadge label={`${c.overdue} ${label('متأخرة', 'overdue')}`} tone="critical" /> : null}
              {c.stalled ? <Pill label={label('واقفة', 'Stalled')} /> : null}
            </HomeRow>
          ))}
        </View>
      ) : null}
      {callbacks.length ? (
        <View testID="today-coldcall-callbacks" style={styles.list}>
          <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{t(lang, 'cc_callbacksDue')}</Text>
          {callbacks.map((cb) => (
            <HomeRow
              key={cb.id}
              testID={`today-cc-callback-${cb.id}`}
              icon="phone"
              title={cb.name || cb.phone || cb.sheetTitle}
              detail={[t(lang, 'cc_call_back'), cb.sheetTitle, cb.callbackAt ? rowDate(lang, cb.callbackAt) : null].filter(Boolean).join(' · ')}
              onPress={() => stack.navigate('ColdCallSheet', { id: cb.sheetId, title: cb.sheetTitle })}
            >
              {cb.phone ? <TodayCall phone={cb.phone} label={t(lang, 'call')} /> : undefined}
            </HomeRow>
          ))}
        </View>
      ) : null}
      {leases.length ? (
        <View testID="today-leases" style={styles.list}>
          <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{t(lang, 'leasesSoon')}</Text>
          {leases.map((z) => (
            <HomeRow key={z.code} testID={`today-lease-${z.code}`} icon="units" title={z.code} detail={z.tenant}
              value={`${z.daysLeft} ${t(lang, 'daysN')}`} urgent={z.daysLeft <= 60} onPress={() => stack.navigate('Unit', { code: z.code })} />
          ))}
        </View>
      ) : null}
      {cards ? <TodayCards cards={cards} /> : null}
      {moreTasks > 0 ? <Text style={[styles.more, { color: colors.muted }]}>{t(lang, 'moreTasks')} {moreTasks}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  content: { gap: spacing.md },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, alignItems: 'center' },
  statN: { fontSize: typeScale.title.fontSize, fontWeight: '800' },
  empty: { minHeight: 120 },
  cardAlert: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderStartWidth: 4 },
  taskInfo: { flex: 1, gap: 2 },
  name: { fontSize: typeScale.body.fontSize, fontWeight: '700' },
  more: { textAlign: 'center' },
});
