import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SUPPORT_STARTER_LABELS,
  SUPPORT_STATUSES,
  type Lang,
  type SupportStatus,
  type SupportTicket,
  type SupportTrendPeriod,
  type SupportTrendRow,
} from '@wehdathub/shared';
import Svg, { Rect } from 'react-native-svg';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { AppText as Text, AppTextInput as TextInput } from '../../components/AppText';
import { Button } from '../../components/Button';
import { SegmentedControl } from '../../components/Charts';
import { Chips } from '../../components/Chips';
import { PressableScale } from '../../components/PressableScale';
import { KpiTile, SectionCard } from '../../components/SectionCard';
import { ErrorView, Loading } from '../../components/StateViews';
import { Tag } from '../../components/Tag';
import { toast } from '../../components/Toast';
import { rowDate } from '../../dates';
import { errorText } from '../../errors';
import { radius, spacing, typeScale, useTheme } from '../../theme';
import { ownerOnly, ownerStyles } from './parts';

const L = (lang: Lang, ar: string, en: string) => (lang === 'en' ? en : ar);

const ownerStatusLabel = (lang: Lang, s: SupportStatus | 'all'): string => {
  switch (s) {
    case 'open': return L(lang, 'مفتوحة', 'Open');
    case 'waiting_user': return L(lang, 'بانتظار العميل', 'Waiting');
    case 'snoozed': return L(lang, 'مؤجلة', 'Snoozed');
    case 'resolved': return L(lang, 'محلولة', 'Resolved');
    default: return L(lang, 'الكل', 'All');
  }
};

const statusTone = (s: SupportStatus): 'neutral' | 'brand' | 'warn' => {
  if (s === 'open') return 'warn';
  if (s === 'waiting_user') return 'brand';
  if (s === 'resolved') return 'brand';
  return 'neutral';
};

const fmtReply = (mins: number | null, lang: Lang) => {
  if (mins === null || mins === undefined) return '—';
  if (mins < 60) return L(lang, `${mins} د`, `${mins}m`);
  return L(lang, `${Math.round((mins / 60) * 10) / 10} س`, `${Math.round((mins / 60) * 10) / 10}h`);
};

/** Dual-bar SVG chart (Opened vs Resolved) reusing theme tokens. */
function SupportTrendBars({ rows, lang }: { rows: SupportTrendRow[]; lang: Lang }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...rows.flatMap((r) => [r.opened, r.resolved]));
  const W = 280;
  const H = 84;
  const slot = W / Math.max(1, rows.length);
  const bw = Math.min(10, Math.max(3, slot * 0.34));
  return (
    <View style={styles.chartWrap}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        {rows.map((r, i) => {
          const x = i * slot + (slot - bw * 2 - 2) / 2;
          const oh = r.opened > 0 ? Math.max(3, Math.round((r.opened / max) * (H - 8))) : 0;
          const rh = r.resolved > 0 ? Math.max(3, Math.round((r.resolved / max) * (H - 8))) : 0;
          return (
            <React.Fragment key={r.label}>
              <Rect x={x} y={H - oh} width={bw} height={oh} rx={2} fill={colors.primary} />
              <Rect x={x + bw + 2} y={H - rh} width={bw} height={rh} rx={2} fill={colors.ok} />
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={styles.chartLegend}>
        <Text variant="caption" style={{ color: colors.muted }}>
          {rows[0]?.label ?? ''} — {rows[rows.length - 1]?.label ?? ''}
        </Text>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
            <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'مفتوحة', 'Opened')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.ok }]} />
            <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'محلولة', 'Resolved')}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Platform Owner Mobile Support Desk: KPIs, Weekly/Monthly/Yearly trends, search+autocomplete, labels, and thread reply. */
export const OwnerSupportScreen = ownerOnly(function OwnerSupport() {
  const lang = currentLang();
  const { colors } = useTheme();
  const qc = useQueryClient();

  const [status, setStatus] = useState<SupportStatus | 'all'>('open');
  const [label, setLabel] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [q, setQ] = useState('');
  const [period, setPeriod] = useState<SupportTrendPeriod>('weekly');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [nextStatus, setNextStatus] = useState<SupportStatus>('waiting_user');
  const [labelsInput, setLabelsInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const summaryQ = useQuery({
    queryKey: ['platform', 'support', 'summary'],
    queryFn: ({ signal }) => api.platformSupportSummary(signal),
  });
  const trendsQ = useQuery({
    queryKey: ['platform', 'support', 'trends', period],
    queryFn: ({ signal }) => api.platformSupportTrends(period, signal),
  });
  const listQ = useQuery({
    queryKey: ['platform', 'support', 'list', status, label, overdueOnly, q],
    queryFn: ({ signal }) => api.platformSupportList({ status, label: label || undefined, overdue: overdueOnly, q: q.trim() || undefined }, signal),
  });
  const acQ = useQuery({
    queryKey: ['platform', 'support', 'ac', q],
    enabled: q.trim().length >= 2 && selectedId === null,
    queryFn: ({ signal }) => api.platformSupportAutocomplete(q.trim(), signal),
  });
  const detailQ = useQuery({
    queryKey: ['platform', 'support', 'detail', selectedId],
    enabled: selectedId !== null,
    queryFn: async ({ signal }) => {
      const data = await api.platformSupportGet(selectedId as number, signal);
      setLabelsInput(data.ticket.labels.join(', '));
      return data;
    },
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['platform', 'support'] });
  };

  const replyM = useMutation({
    mutationFn: () => api.platformSupportReply(selectedId as number, { body: replyText.trim(), status: nextStatus }),
    onSuccess: () => {
      setReplyText('');
      invalidateAll();
      toast(L(lang, 'تم إرسال الرد.', 'Reply sent.'));
    },
    onError: (e) => toast(errorText(e, lang), true),
  });

  const updateM = useMutation({
    mutationFn: (payload: { status?: SupportStatus; labels?: string[]; snoozedUntil?: string | null }) => api.platformSupportUpdate(selectedId as number, payload),
    onSuccess: () => {
      invalidateAll();
      toast(L(lang, 'تم الحفظ.', 'Saved.'));
    },
    onError: (e) => toast(errorText(e, lang), true),
  });

  const onRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([summaryQ.refetch(), trendsQ.refetch(), listQ.refetch(), ...(selectedId ? [detailQ.refetch()] : [])]); }
    finally { setRefreshing(false); }
  };

  const sum = summaryQ.data;
  const lateHours = sum?.lateHours ?? 4;

  // Detail drill-down view when a ticket is selected
  if (selectedId !== null) {
    return (
      <ScrollView
        testID="owner-support-detail"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={ownerStyles.page}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Button variant="secondary" size="sm" label={L(lang, 'رجوع للقائمة', 'Back to tickets')} onPress={() => setSelectedId(null)} />
        {detailQ.isPending ? (
          <Loading kind="cards" label={L(lang, 'جاري التحميل...', 'Loading...')} />
        ) : detailQ.isError || !detailQ.data ? (
          <ErrorView message={errorText(detailQ.error, lang)} retryLabel={L(lang, 'جرّب تاني', 'Retry')} onRetry={async () => { await detailQ.refetch(); }} />
        ) : (
          <>
            <SectionCard title={`#${detailQ.data.ticket.id} ${detailQ.data.ticket.subject}`}>
              <View style={styles.metaRow}>
                <Tag tone={statusTone(detailQ.data.ticket.status)} label={ownerStatusLabel(lang, detailQ.data.ticket.status)} />
                {detailQ.data.ticket.overdue ? <Tag tone="warn" label={L(lang, `متأخرة (+${lateHours}س)`, `Late (> ${lateHours}h)`)} /> : null}
                {detailQ.data.ticket.isMatchedAccount ? <Tag tone="brand" label={L(lang, 'حساب مطابق', 'Matched account')} /> : null}
              </View>
              <Text variant="caption" style={{ color: colors.muted }}>
                {[detailQ.data.ticket.agencyName, detailQ.data.ticket.agencyPlan, detailQ.data.ticket.brokerName, detailQ.data.ticket.brokerPhone || detailQ.data.ticket.contactPhone, detailQ.data.ticket.platform, detailQ.data.ticket.appVersion].filter(Boolean).join(' · ')}
              </Text>
              <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'تغيير الحالة سريعاً', 'Quick status')}</Text>
              <Chips<SupportStatus>
                testID="owner-support-quick-status"
                value={detailQ.data.ticket.status}
                disabled={updateM.isPending}
                onChange={(st) => {
                  updateM.mutate({
                    status: st,
                    snoozedUntil: st === 'snoozed' ? new Date(Date.now() + 24 * 3600 * 1000).toISOString() : null,
                  });
                }}
                options={SUPPORT_STATUSES.map((st) => ({ value: st, label: ownerStatusLabel(lang, st) }))}
              />
              <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'الوسوم (مفصولة بفاصلة)', 'Labels (comma-separated)')}</Text>
              <TextInput
                value={labelsInput}
                onChangeText={setLabelsInput}
                placeholder="bug, urgent, billing"
                placeholderTextColor={colors.muted}
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
              />
              <Button
                size="sm"
                variant="secondary"
                label={L(lang, 'حفظ الوسوم', 'Save labels')}
                loading={updateM.isPending}
                disabled={updateM.isPending}
                onPress={() => updateM.mutate({ labels: labelsInput.split(',').map((s) => s.trim()).filter(Boolean) })}
              />
            </SectionCard>

            <SectionCard title={L(lang, 'المحادثة', 'Conversation')}>
              <View style={styles.list}>
                {detailQ.data.messages.map((m) => (
                  <View
                    key={m.id}
                    style={[
                      styles.msg,
                      {
                        borderColor: m.senderRole === 'owner' ? colors.primary : colors.border,
                        backgroundColor: m.senderRole === 'owner' ? colors.cardSubtle : colors.card,
                      },
                    ]}
                  >
                    <View style={styles.msgHead}>
                      <Text variant="caption" weight="bold" style={{ color: colors.text }}>
                        {m.senderRole === 'owner' ? L(lang, 'أنت (الدعم)', 'You (Support)') : (m.senderName || L(lang, 'المستخدم', 'User'))}
                      </Text>
                      <Text variant="caption" style={{ color: colors.muted }}>{rowDate(lang, m.createdAt)}</Text>
                    </View>
                    <Text variant="bodySm" style={{ color: colors.text }}>{m.body}</Text>
                  </View>
                ))}
              </View>
            </SectionCard>

            <SectionCard title={L(lang, 'الرد', 'Reply')}>
              <TextInput
                value={replyText}
                onChangeText={setReplyText}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                placeholder={L(lang, 'اكتب ردك هنا...', 'Write your reply...')}
                placeholderTextColor={colors.muted}
                style={[styles.textarea, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                editable={!replyM.isPending}
              />
              <Chips<SupportStatus>
                value={nextStatus}
                onChange={setNextStatus}
                options={[
                  { value: 'waiting_user', label: L(lang, 'بانتظار العميل', 'Waiting') },
                  { value: 'resolved', label: L(lang, 'محلولة', 'Resolved') },
                  { value: 'open', label: L(lang, 'مفتوحة', 'Keep open') },
                ]}
              />
              <Button
                label={L(lang, 'ابعت الرد', 'Send reply')}
                loading={replyM.isPending}
                disabled={!replyText.trim() || replyM.isPending}
                onPress={() => replyM.mutate()}
              />
            </SectionCard>
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      testID="owner-support-desk"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={ownerStyles.page}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={ownerStyles.tiles}>
        <KpiTile
          keepZero
          label={L(lang, 'بدون رد', 'Unanswered')}
          value={String(sum?.unanswered ?? 0)}
          tone={(sum?.unanswered ?? 0) > 0 ? 'warn' : 'ok'}
          onPress={() => { setOverdueOnly(false); setStatus('open'); }}
        />
        <KpiTile
          keepZero
          label={L(lang, `متأخرة (+${lateHours}س)`, `Late (> ${lateHours}h)`)}
          value={String(sum?.overdue ?? 0)}
          tone={(sum?.overdue ?? 0) > 0 ? 'critical' : 'ok'}
          onPress={() => { setOverdueOnly(true); setStatus('open'); }}
        />
        <KpiTile
          label={L(lang, 'متوسط أول رد', 'Avg. first reply')}
          value={fmtReply(sum?.avgFirstReplyMinutes ?? null, lang)}
          tone="neutral"
        />
      </View>

      <SectionCard title={L(lang, 'حركة التذاكر', 'Ticket trends')}>
        <SegmentedControl<SupportTrendPeriod>
          testID="owner-support-period"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'weekly', label: L(lang, 'أسبوعي', 'Weekly') },
            { value: 'monthly', label: L(lang, 'شهري', 'Monthly') },
            { value: 'yearly', label: L(lang, 'سنوي', 'Yearly') },
          ]}
        />
        {trendsQ.data?.rows?.length ? (
          <SupportTrendBars rows={trendsQ.data.rows} lang={lang} />
        ) : (
          <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'مفيش بيانات كفاية للرسم البياني لسه.', 'Not enough data yet.')}</Text>
        )}
      </SectionCard>

      <SectionCard title={L(lang, 'بحث وفلاتر', 'Search & filters')}>
        <TextInput
          testID="owner-support-search"
          value={q}
          onChangeText={setQ}
          placeholder={L(lang, 'ابحث برقم التذكرة، الموبايل، الاسم، أو النص...', 'Search ticket #, phone, name, or text...')}
          placeholderTextColor={colors.muted}
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
        />
        {q.trim().length >= 2 && acQ.data?.items?.length ? (
          <View style={[styles.acBox, { borderColor: colors.border, backgroundColor: colors.card }]}>
            {acQ.data.items.slice(0, 5).map((it) => (
              <PressableScale key={it.id} onPress={() => setSelectedId(it.id)} style={styles.acItem}>
                <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>#{it.id} {it.subject}</Text>
                <Text variant="caption" style={{ color: colors.muted }}>
                  {[it.brokerName, it.agencyName, it.phone].filter(Boolean).join(' · ') || L(lang, 'زائر', 'Visitor')}
                </Text>
              </PressableScale>
            ))}
          </View>
        ) : null}
        <Chips<SupportStatus | 'all'>
          value={overdueOnly ? 'all' : status}
          onChange={(v) => { setOverdueOnly(false); setStatus(v); }}
          options={([...SUPPORT_STATUSES, 'all'] as (SupportStatus | 'all')[]).map((st) => ({ value: st, label: ownerStatusLabel(lang, st) }))}
        />
        <Chips<string>
          value={label}
          onChange={(v) => setLabel(v === label ? '' : v)}
          options={(listQ.data?.labels ?? [...SUPPORT_STARTER_LABELS]).map((lbl) => ({ value: lbl, label: lbl }))}
        />
      </SectionCard>

      <SectionCard title={L(lang, 'التذاكر', 'Tickets')}>
        {listQ.isPending ? (
          <Loading kind="rows" label={L(lang, 'جاري التحميل...', 'Loading...')} />
        ) : listQ.isError ? (
          <ErrorView message={errorText(listQ.error, lang)} retryLabel={L(lang, 'جرّب تاني', 'Retry')} onRetry={async () => { await listQ.refetch(); }} />
        ) : listQ.data.items.length === 0 ? (
          <Text variant="bodySm" style={{ color: colors.muted }}>{L(lang, 'مفيش تذاكر في الفلتر ده.', 'No tickets match this filter.')}</Text>
        ) : (
          <View style={styles.list}>
            {listQ.data.items.map((t: SupportTicket) => (
              <PressableScale
                key={t.id}
                testID={`owner-support-row-${t.id}`}
                onPress={() => setSelectedId(t.id)}
                style={[styles.row, { borderColor: colors.border, backgroundColor: colors.card }]}
              >
                <View style={styles.rowTop}>
                  <Text variant="caption" style={{ color: colors.muted }}>#{t.id}</Text>
                  <Text variant="bodySm" weight="bold" style={[styles.flex, { color: colors.text }]} numberOfLines={1}>{t.subject}</Text>
                </View>
                <Text variant="caption" style={{ color: colors.muted }} numberOfLines={1}>
                  {[t.brokerName, t.agencyName, t.brokerPhone || t.contactPhone].filter(Boolean).join(' · ') || L(lang, 'زائر', 'Visitor')}
                </Text>
                <View style={styles.metaRow}>
                  <Tag tone={t.overdue ? 'warn' : statusTone(t.status)} label={t.overdue ? L(lang, `متأخرة (+${lateHours}س)`, `Late (> ${lateHours}h)`) : ownerStatusLabel(lang, t.status)} />
                  {t.labels.slice(0, 3).map((lbl) => <Tag key={lbl} tone={lbl === 'urgent' ? 'warn' : 'neutral'} label={lbl} />)}
                </View>
              </PressableScale>
            ))}
          </View>
        )}
      </SectionCard>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontSize: typeScale.body.fontSize },
  textarea: { minHeight: 92, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: typeScale.body.fontSize },
  list: { gap: spacing.sm },
  row: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  msg: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: 4 },
  msgHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  acBox: { borderWidth: 1, borderRadius: radius.md, padding: spacing.xs, gap: 2 },
  acItem: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm },
  chartWrap: { gap: spacing.xs },
  chartLegend: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  legendRow: { flexDirection: 'row', gap: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
