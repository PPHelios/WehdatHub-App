import React, { useState } from 'react';
import { AccessibilityInfo, Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, type HomeScope, type TodayAgendaFilter, type TodayTask } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { toast } from './Toast';
import { bannerText, preEndStatus, unitWarnPct, usePlanState } from '../planState';
import { planT, preEndText, unitCapText } from '../planText';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { Button } from './Button';
import { SegmentedControl } from './Charts';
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

const PAGE_SIZE = 8;
const KIND_LABEL: Record<TodayTask['kind'], StringKey> = { late: 'late', viewing: 'viewing', hot: 'hot', call: 'callTask', matches: 'matches' };
const KIND_ICON: Record<TodayTask['kind'], IconName> = { late: 'bell', viewing: 'calendar', hot: 'pulse', call: 'phone', matches: 'units' };

export function TodayCall({ phone, label }: { phone: string; label: string }) {
  return <Button home label={label} variant="primary" icon="phone" size="sm" onPress={() => Linking.openURL(`tel:+${phone}`)} />;
}

export function TodayWhatsApp({ phone, label }: { phone: string; label: string }) {
  return <Button home label={label} variant="secondary" icon="chat" size="sm" onPress={() => Linking.openURL(`https://wa.me/${phone}`)} />;
}

export function TodayDetails({ brief, scope, entry = false, suppressLoading = false, part }: {
  brief?: { ops: boolean; units: boolean; viewing: TodayTask | null; approvals?: boolean; approvalsAccess?: boolean; approvalsNames?: boolean; commissions?: boolean; leases?: boolean };
  scope?: HomeScope;
  entry?: boolean;
  suppressLoading?: boolean;
  /** The home shows the day in its fixed places: alerts on top, the agenda under the urgent cards, the rest with Needs action. */
  part?: 'alerts' | 'agenda' | 'rest';
} = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const locale = lang === 'ar' ? AR_LOCALE : 'en-GB';
  const stack = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [agenda, setAgenda] = useState<TodayAgendaFilter>('all');
  const [outcome, setOutcome] = useState<ChoiceAsk | null>(null);
  const [open, setOpen] = useState(false);
  const me = useAuth((s) => s.broker?.id);
  const queries = useQueryClient();
  const isAgenda = Boolean(brief) && !entry;
  const isDefaultAgenda = isAgenda && agenda === 'all';
  const q = useQuery({
    queryKey: isAgenda && !isDefaultAgenda ? ['today', 'agenda', agenda, scope ?? 'me'] : ['today'],
    queryFn: () => (isAgenda ? api.today({ agenda, scope, offset: 0, limit: PAGE_SIZE }) : api.today()),
  });
  const planState = usePlanState();
  // One no-answer save per lead at a time; on failure the task stays in the list, so the same row is the retry.
  const saving = React.useRef(new Set<string>());

  // One failure line on Home (the alerts part), never an empty section that reads as "nothing to do".
  if (part && part !== 'agenda' && q.isPending) return null;
  if (part === 'rest' && (q.isError || !q.data)) return null;
  if (q.isPending) return suppressLoading ? null : <Loading kind="lines" label={t(lang, 'loading')} />;
  if (q.isError || !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} altLabel={t(lang, 'openUnits')} onAlt={() => stack.navigate('UnitsList')} />;
  const { counts, tasks, moreTasks, coldCallCallbacks, coldCallDue, coldCallCampaigns } = q.data;
  const callbacks = coldCallCallbacks ?? [];
  const viewing = brief?.viewing;
  const remaining = viewing && (!isAgenda || agenda !== 'viewings') ? tasks.filter((task) => !(
    task.kind === 'viewing' && task.ref === viewing.ref && task.at === viewing.at
    && (!task.phone || task.phone === viewing.phone) && (!task.unitCode || task.unitCode === viewing.unitCode)
  )) : tasks;
  const fmtTaskNote = (task: TodayTask) => {
    const time = task.at && Number.isFinite(Date.parse(task.at))
      ? (task.kind === 'late'
        ? new Date(task.at).toLocaleDateString(locale, { timeZone: 'Africa/Cairo', weekday: 'short', day: 'numeric', month: 'short' })
        : new Date(task.at).toLocaleTimeString(locale, { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }))
      : null;
    const kindLabel = task.nextViewing ? t(lang, 'pc_viewing') : t(lang, KIND_LABEL[task.kind]);
    return [kindLabel, time, task.matches ? `${task.matches}` : null, task.unitCode].filter(Boolean).join(' · ');
  };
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

  // The day's totals. A few open in place; more than one page of them opens the full list instead.
  const calls = Math.max(0, counts.followUpsToday - counts.viewings);
  const many = moreTasks > 0 && agenda === 'all';
  const next = remaining.find((task) => task.kind === 'call' || task.kind === 'viewing') ?? remaining[0];
  const shownTasks = open && !many ? remaining : next ? [next] : [];
  const scopeNav = scope === 'team' ? { team: 'members' } : scope === 'agency' || !me ? {} : { broker: me };
  const totals = [calls ? `${t(lang, 'ag_calls')} ${calls.toLocaleString(locale)}` : null, counts.viewings ? `${t(lang, 'ag_viewings')} ${counts.viewings.toLocaleString(locale)}` : null].filter(Boolean).join(' · ');
  /** No answer: logged on the lead, then its follow-up form opens. */
  const noAnswer = async (ref: string) => {
    if (saving.current.has(ref)) return;
    saving.current.add(ref);
    try {
      const { lead } = await api.lead(ref);
      await api.leadCalled(ref, lead.version, 'no_answer');
      AccessibilityInfo.announceForAccessibility?.(t(lang, 'll_noAnswer'));
      for (const key of ['today', 'inbox', 'lead']) queries.invalidateQueries({ queryKey: [key] });
      stack.navigate('Lead', { ref, schedule: 'call' });
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      saving.current.delete(ref);
    }
  };

  return (
    <View testID={part && part !== 'agenda' ? `today-details-${part}` : 'today-details'} style={styles.content}>
      {part === undefined || part === 'alerts' ? <>
      {planState.phase !== 'none' ? (
        <View testID="today-plan-expired" style={[styles.cardAlert, { backgroundColor: colors.card, borderColor: colors.border, borderStartColor: planState.phase === 'grace' ? colors.warn : colors.danger }]}>
          <View style={styles.taskInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{planState.phase === 'grace' ? (t(lang, 'iC_grace')) : planState.phase === 'readonly' ? (t(lang, 'iC_readonly')) : (t(lang, 'iC_stopped'))}</Text>
            <Text style={{ color: colors.text }}>{bannerText(lang, planState.phase, planState.daysLeft, planState.manager)}</Text>
          </View>
        </View>
      ) : null}

      {preEnd ? (
        <View testID="today-plan-pre-end" style={[styles.cardAlert, { backgroundColor: colors.card, borderColor: colors.border, borderStartColor: colors.warn }]}>
          <View style={styles.taskInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{t(lang, 'iC_planAlert')}</Text>
            <Text style={{ color: colors.text }}>{preEndText(lang, preEnd.source, preEnd.daysLeft)}</Text>
            {!planState.manager ? <Text style={{ color: colors.muted }}>{planT(lang, 'askManager')}</Text> : null}
          </View>
        </View>
      ) : null}

      {unitPct !== null ? (
        <View testID="today-unit-cap-warn" style={[styles.cardAlert, { backgroundColor: colors.card, borderColor: colors.border, borderStartColor: unitPct >= 100 ? colors.danger : colors.warn }]}>
          <View style={styles.taskInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{unitPct >= 100 ? (t(lang, 'iC_unitLimitReached')) : (t(lang, 'iC_unitLimitWarn'))}</Text>
            <Text style={{ color: colors.text }}>{unitCapText(lang, unitPct)}</Text>
          </View>
        </View>
      ) : null}

      </> : null}
      {part === undefined || part === 'agenda' ? <>
      {!brief && used.length ? <View style={styles.stats}>
        {used.map(([k, n, tone]) => (
          <View key={k} style={[styles.stat, [{ backgroundColor: colors.card, borderColor: colors.border, borderTopColor: tone }, sx.borderTopWidth3]]}>
            <Text style={[styles.statN, { color: tone === colors.primary ? colors.primaryText : tone === colors.accent ? colors.accentText : tone }]}>{n}</Text>
            <Text style={{ color: colors.muted }}>{t(lang, k)}</Text>
          </View>
        ))}
      </View> : null}
      {isAgenda ? (
        <View testID="home-agenda" style={styles.list}>
          <ChoiceSheet home ask={outcome} onClose={() => setOutcome(null)} cancelLabel={t(lang, 'cancel')} testID="agenda-outcome" />
          <View style={styles.headRow}>
            <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{t(lang, 'ag_title')}</Text>
            <UrgencyBadge testID="agenda-right-now" tone="neutral" label={t(lang, 'sh_rightNow')} />
          </View>
          {totals ? <Text testID="home-agenda-totals" style={{ color: colors.muted }}>{totals}</Text> : null}
          {open && !many ? (
            <SegmentedControl
              testID="home-agenda-filter"
              value={agenda}
              onChange={(next) => { setAgenda(next); }}
              options={[
                { value: 'all', label: t(lang, 'ag_all') },
                { value: 'calls', label: t(lang, 'ag_calls') },
                { value: 'viewings', label: t(lang, 'ag_viewings') },
              ]}
            />
          ) : null}
          {shownTasks.length ? shownTasks.map((task) => (
            <HomeRow
              key={`${task.ref}-${task.kind}`}
              testID={task.nextViewing ? 'agenda-next-viewing' : 'today-task'}
              featured={Boolean(task.nextViewing)}
              urgent={task.kind === 'late'}
              icon={KIND_ICON[task.kind]}
              title={task.name || task.ref}
              detail={fmtTaskNote(task)}
              onPress={() => stack.navigate('Lead', { ref: task.ref })}
            >
              {task.phone ? (
                <View style={styles.actionRow}>
                  <View style={styles.grow}><TodayCall phone={task.phone} label={t(lang, 'call')} /></View>
                  <View style={styles.grow}><TodayWhatsApp phone={task.phone} label={t(lang, 'ag_whatsapp')} /></View>
                  {task.kind !== 'viewing' ? <View style={styles.grow}><Button home testID={`agenda-noanswer-${task.ref}`} size="sm" variant="quiet" label={lang === 'ar' ? 'نتيجة الاتصال' : 'Call result'} onPress={() => setOutcome({
                    title: task.name || task.ref,
                    body: lang === 'ar' ? 'سجّل إن العميل ما ردّش وحدّد ميعاد للمكالمة الجاية.' : 'Log no answer and schedule the next call.',
                    actions: [{ testID: 'agenda-confirm-noanswer', label: t(lang, 'll_noAnswer'), onPress: () => { void noAnswer(task.ref); } }],
                  })} /></View> : null}
                </View>
              ) : null}
            </HomeRow>
          )) : (
            <HomeRow
              testID="home-agenda-empty"
              subtle
              chevron={agenda !== 'all'}
              icon="check"
              title={t(lang, agenda === 'all' ? 'ag_emptyAll' : 'ag_emptyFilter')}
              onPress={agenda !== 'all' ? () => setAgenda('all') : undefined}
            />
          )}
          {many ? (
            <View testID="home-agenda-links" style={styles.actionRow}>
              {calls ? <Button home testID="home-agenda-calls" size="sm" variant="quiet" label={`${t(lang, 'homeSeeAllN').replace('{n}', calls.toLocaleString(locale))} · ${t(lang, 'ag_calls')}`} onPress={() => stack.navigate('LeadsList', { tab: 'calls_today', ...scopeNav })} /> : null}
              {counts.viewings ? <Button home testID="home-agenda-viewings" size="sm" variant="quiet" label={`${t(lang, 'homeSeeAllN').replace('{n}', counts.viewings.toLocaleString(locale))} · ${t(lang, 'ag_viewings')}`} onPress={() => stack.navigate('Calendar', { homeQueue: 'today', scope })} /> : null}
              {!calls && !counts.viewings ? <Button home testID="home-agenda-late" size="sm" variant="critical" label={t(lang, 'late')} onPress={() => stack.navigate('LeadsList', { tab: 'overdue_calls', ...scopeNav })} /> : null}
            </View>
          ) : remaining.length > 1 || open ? (
            <Button home testID="home-agenda-toggle" size="sm" variant="quiet" icon={open ? 'chevron-up' : 'chevron-down'} label={open ? t(lang, 'sh_showLess') : t(lang, 'homeSeeAllN').replace('{n}', remaining.length.toLocaleString(locale))}
              onPress={() => { setOpen((v) => !v); setAgenda('all'); }} />
          ) : null}
        </View>
      ) : !brief && !remaining.length && !callbacks.length && !coldCallDue?.due && !coldCallCampaigns?.length ? (
        <View style={styles.empty}><EmptyView icon="check" title={t(lang, 'allClear')} hint={t(lang, 'allClearHint')} actionLabel={t(lang, 'openUnits')} actionVariant="primary" onAction={() => stack.navigate('UnitsList')} /></View>
      ) : (
        remaining.length ? <View style={styles.list}>
          {brief ? <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{t(lang, 'iC_todayTasks')}</Text> : null}
          {remaining.map((task) => (
            <HomeRow key={task.ref} testID="today-task" icon={KIND_ICON[task.kind]} title={task.name || task.ref}
              detail={[t(lang, KIND_LABEL[task.kind]), task.matches, task.unitCode].filter(Boolean).join(' · ')}
              onPress={() => stack.navigate('Lead', { ref: task.ref })}>
              {task.phone ? <TodayCall phone={task.phone} label={t(lang, 'call')} /> : null}
            </HomeRow>
          ))}
        </View> : null
      )}
      </> : null}
      {part === undefined || part === 'rest' ? <>
      {part !== 'rest' && coldCallDue?.due ? (
        <View style={styles.list}>
          <HomeRow testID="today-cold-due" icon="phone" title={t(lang, 'iC_callsDueNow')}
            onPress={() => stack.navigate('ColdCallSheet', { id: 'all-due', title: t(lang, 'iC_myDueCold') })}>
            <Pill label={String(coldCallDue.due)} tone="accent" />
          </HomeRow>
        </View>
      ) : null}
      {part !== 'rest' && coldCallCampaigns?.length ? (
        <View testID="today-campaigns" style={styles.list}>
          <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{t(lang, 'iC_campaigns')}</Text>
          {coldCallCampaigns.map((c) => (
            <HomeRow key={c.runId} testID={`today-campaign-${c.runId}`} icon="phone" title={c.campaign} detail={c.sheet}
              onPress={() => stack.navigate('ColdCallSheet', { id: c.sheetId, title: c.sheet })}>
              <Text style={{ color: colors.text }}>{`${c.attempted}${c.eligible != null ? ' / ' + c.eligible : ''} ${t(lang, 'iC_called')} · ${c.newLeads} ${t(lang, 'iC_leads')} · ${c.ownersAdded} ${t(lang, 'iC_owners')} · ${c.unitsCreated} ${t(lang, 'iC_units')}`}</Text>
              {c.overdue > 0 ? <UrgencyBadge label={`${c.overdue} ${t(lang, 'iC_overdue')}`} tone="critical" /> : null}
              {c.stalled ? <Pill label={t(lang, 'iC_stalled')} /> : null}
            </HomeRow>
          ))}
        </View>
      ) : null}
      {part !== 'rest' && callbacks.length ? (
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
          <View style={styles.headRow}>
            <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{t(lang, 'leasesSoon')}</Text>
            {brief ? <UrgencyBadge tone="neutral" label={t(lang, 'sh_rightNow')} /> : null}
          </View>
          {leases.map((z) => (
            <HomeRow key={z.code} testID={`today-lease-${z.code}`} icon="units" title={z.code} detail={z.tenant}
              value={`${z.daysLeft} ${t(lang, 'daysN')}`} urgent={z.daysLeft <= 60} onPress={() => stack.navigate('Unit', { code: z.code })} />
          ))}
        </View>
      ) : null}
      {cards ? <TodayCards cards={cards} /> : null}
      {!isAgenda && moreTasks > 0 ? <Text style={[styles.more, { color: colors.muted }]}>{t(lang, 'moreTasks')} {moreTasks}</Text> : null}
      </> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 96 },
  pageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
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
